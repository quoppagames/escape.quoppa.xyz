import { create } from 'zustand';
import builtIn from 'virtual:rooms';
import { AssetStore } from '../engine/assets';
import { listRooms, readFiles, removeRoom, writeRoom, type SavedRoom } from '../engine/db';
import { clearEndings, clearProgress, openProgress } from '../engine/progress';
import { loadBundledLevel } from '../engine/library';
import { mapAssets } from '../engine/refs';
import { parseLevel, type LevelDefinition } from '../types/level.schema';
import { askToLeave } from '../ui/Ask';
import { useGameStore } from './useGameStore';

export interface Cartridge {
  key: string;
  kind: 'built-in' | 'copy' | 'mine';
  title: string;
  description: string;
  author: string;
  difficulty: LevelDefinition['difficulty'];
  minutes: number;
  cover: string;
}
export interface Loaded { key: string; level: LevelDefinition; assets: AssetStore }

interface Library {
  mine: Cartridge[];
  selected: string;
  /** How autosave is doing for the room that is open. */
  saving: 'idle' | 'saving' | 'saved' | 'error';
  select: (key: string) => void;
  refresh: () => Promise<void>;
  add: (level: LevelDefinition, assets: AssetStore) => Promise<string>;
  remove: (key: string) => Promise<void>;
}

export const BUILT_IN: Cartridge[] = builtIn.map(({ slug, ...r }) => ({ ...r, key: `/levels/${slug}`, kind: 'built-in' }));

/** The address that opens the shelf with a room already picked. Only built-in rooms have one. */
export const roomPath = (key: string) => `/room/${key.replace('/levels/', '')}/`;
const { pathname, search } = window.location;
const slug = /^\/room\/([^/]+)\/?$/.exec(pathname)?.[1] ?? new URLSearchParams(search).get('room');
const linked = BUILT_IN.find((c) => c.key === `/levels/${slug}`), first = (linked ?? BUILT_IN[0])?.key ?? '';

const about = document.querySelector('meta[name="description"]'), general = about?.getAttribute('content') ?? '';
/** Keeps the address bar, the tab and the page's own details in step with the room on show. */
function describePage(room?: Cartridge) {
  const own = room?.kind === 'built-in' ? room : undefined, path = own ? roomPath(own.key) : '/';
  if (window.location.pathname + window.location.search !== path) window.history.replaceState(null, '', path);
  document.title = own ? `${own.title} | Quoppa Escape Studio` : 'Quoppa Escape Studio';
  about?.setAttribute('content', own?.description ?? general);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', `https://escape.quoppa.xyz${path}`);
}
if (linked || pathname !== '/') describePage(linked);

let saved: SavedRoom[] = [], covers: string[] = [];
let queue: Promise<unknown> = Promise.resolve();
const newId = () => `room-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Collects the exact assets referenced by the room, with normalized relative paths. */
function usedFiles(level: LevelDefinition, assets: AssetStore): Map<string, Blob> {
  const used = new Map<string, Blob>();
  mapAssets(level, (src) => { const p = src.replace(/^\.\//, ''), f = assets.files.get(p); if (f) used.set(p, f); return src; });
  return used;
}

async function sameBytes(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size) return false;
  const x = new Uint8Array(await a.arrayBuffer()), y = new Uint8Array(await b.arrayBuffer());
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

async function sameFiles(a: Map<string, Blob>, b: Map<string, Blob>): Promise<boolean> {
  if (a.size !== b.size) return false;
  for (const [path, blob] of a) {
    const other = b.get(path);
    if (!other || !(await sameBytes(blob, other))) return false;
  }
  return true;
}

/** Writes the captured room snapshot directly to storage without touching the queue. */
function write(id: string, level: LevelDefinition, assets: AssetStore, used: Map<string, Blob>): Promise<void> {
  const src = level.cover ?? (level.views.find((v) => v.id === level.startView) ?? level.views[0]).layers[0]?.src ?? '';
  const room: SavedRoom = { id, level, base: assets.base, cover: used.get(src.replace(/^\.\//, '')) ?? assets.resolve(src), updatedAt: Date.now() };
  return writeRoom(room, used);
}

/** Captures the room as it is now, so later edits or a disposed asset store cannot affect the write. */
function save(id: string, level: LevelDefinition, assets: AssetStore): Promise<void> {
  const used = usedFiles(level, assets);
  const job = queue.catch(() => {}).then(() => write(id, level, assets, used));
  queue = job;
  return job;
}

export const useLibrary = create<Library>((set, get) => ({
  mine: [], selected: first, saving: 'idle',
  select: (selected) => { set({ selected }); describePage(BUILT_IN.find((c) => c.key === selected)); },
  refresh: async () => {
    saved = await listRooms();
    covers.forEach((u) => URL.revokeObjectURL(u));
    covers = [];
    const mine = saved.map((r): Cartridge => {
      const l = r.level;
      let cover = r.cover;
      if (typeof cover !== 'string') covers.push((cover = URL.createObjectURL(cover)));
      return { key: r.id, kind: r.base ? 'copy' : 'mine', title: l.title || 'Untitled room', description: l.description, author: l.author, difficulty: l.difficulty, minutes: l.estimatedMinutes, cover };
    });
    const known = [...BUILT_IN, ...mine].some((c) => c.key === get().selected);
    set({ mine, ...(known ? {} : { selected: BUILT_IN[0]?.key ?? mine[0]?.key ?? '' }) });
  },
  add: (level, assets) => {
    // Capture the snapshot synchronously, then run duplicate detection and save atomically on the queue.
    const json = JSON.stringify(level), used = usedFiles(level, assets);
    const job = queue.catch(() => {}).then(async () => {
      const candidates = (await listRooms()).filter((r) => r.base === assets.base && JSON.stringify(r.level) === json);
      for (const r of candidates) {
        if (await sameFiles(used, await readFiles(r.id))) return r.id;
      }
      const id = newId();
      await write(id, level, assets, used);
      return id;
    });
    queue = job;
    void navigator.storage?.persist?.();
    return job;
  },
  remove: async (key) => { await removeRoom(key); clearProgress(key); clearEndings(key); await get().refresh(); },
}));

export async function loadCartridge(key: string): Promise<Loaded> {
  if (key.startsWith('/')) return { key, ...(await loadBundledLevel(key)) };
  const room = saved.find((r) => r.id === key);
  if (!room) throw new Error('This room is no longer saved in this browser.');
  const assets = new AssetStore(room.base);
  (await readFiles(key)).forEach((blob, path) => assets.add(path, blob));
  // A room saved halfway through an edit may not validate yet. The editor can still open it.
  const parsed = parseLevel(room.level);
  return { key, level: parsed.ok ? parsed.level : { ...room.level, journal: room.level.journal ?? { people: [], clues: [] }, chapters: room.level.chapters ?? [] }, assets };
}

/* Autosave: any change to the open room is written shortly after the last edit. */
let timer = 0;
let latest = 0;
function saveNow(): Promise<void> {
  clearTimeout(timer);
  timer = 0;
  const { level, assets, roomId } = useGameStore.getState();
  if (!level || !roomId) return Promise.resolve();
  const turn = ++latest;
  return save(roomId, level, assets).then(
    () => { if (turn === latest && !timer) useLibrary.setState({ saving: 'saved' }); },
    () => { if (turn === latest) useLibrary.setState({ saving: 'error' }); },
  );
}
useGameStore.subscribe((s, p) => {
  if (s.assets !== p.assets) return void useLibrary.setState({ saving: s.roomId ? 'saved' : 'idle' });
  if (s.level === p.level || !s.level) return;
  if (!s.roomId) {
    // First edit of a built-in or blank room: from here on it is the player's own.
    const roomId = newId();
    // Their place in the original stays with the original.
    useGameStore.setState({ roomId, progress: s.progress && openProgress(roomId, s.level), saveConflict: false });
    useLibrary.setState({ selected: roomId });
    void navigator.storage?.persist?.();
  }
  useLibrary.setState({ saving: 'saving' });
  clearTimeout(timer);
  timer = window.setTimeout(() => void saveNow(), 500);
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) void saveNow(); });

/** Finishes saving. Only asks when the browser could not store the changes. */
export async function readyToLeave(): Promise<boolean> {
  if (timer || useLibrary.getState().saving === 'error') await saveNow();
  else await queue.catch(() => {});
  return useLibrary.getState().saving !== 'error' || askToLeave();
}
