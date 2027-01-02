import { create } from 'zustand';
import type { LevelDefinition, View } from '../types/level.schema';
import { pruneReferences, type Pruned } from '../engine/edit';
import { tell } from '../ui/Ask';
import { useGameStore } from './useGameStore';

export type Tab = 'scene' | 'items' | 'puzzles' | 'journal' | 'map' | 'room';
export type Selection = { kind: 'view' | 'layer' | 'hotspot' | 'item' | 'recipe' | 'puzzle' | 'target' | 'clue' | 'person' | 'door' | 'map-room' | 'place'; id: string } | null;

interface EditorStore {
  tab: Tab;
  selection: Selection;
  puzzleId: string | null;
  drawing: boolean;
  hidden: Set<string>;
  past: LevelDefinition[];
  future: LevelDefinition[];
  lastKey: string;
  lastAt: number;
  setTab: (t: Tab) => void;
  select: (s: Selection) => void;
  setPuzzle: (id: string | null) => void;
  setDrawing: (d: boolean) => void;
  toggleHidden: (layerId: string) => void;
  /** Change the level. Edits sharing a key within a moment become one undo step. */
  edit: (fn: (draft: LevelDefinition) => void, key?: string) => void;
  editView: (fn: (view: View) => void, key?: string) => void;
  undo: () => void;
  redo: () => void;
  resetFor: () => void;
}

export const useEditorStore = create<EditorStore>((set, get) => ({
  tab: 'scene', selection: null, puzzleId: null, drawing: false, hidden: new Set(), past: [], future: [], lastKey: '', lastAt: 0,
  setTab: (tab) => set({ tab, selection: null, puzzleId: null, drawing: false }),
  select: (selection) => set({ selection, drawing: false }),
  setPuzzle: (puzzleId) => set({ puzzleId, selection: puzzleId ? { kind: 'puzzle', id: puzzleId } : null, drawing: false }),
  setDrawing: (drawing) => set(drawing ? { drawing, selection: null } : { drawing }),
  toggleHidden: (id) => set((s) => { const hidden = new Set(s.hidden); if (!hidden.delete(id)) hidden.add(id); return { hidden }; }),
  edit: (fn, key = '') => {
    const { level, replaceLevel } = useGameStore.getState();
    if (!level) return;
    const draft = structuredClone(level);
    fn(draft);
    const dropped: Pruned = { hotspots: [], rooms: [] };
    pruneReferences(draft, dropped);
    const { past, lastKey, lastAt } = get(), now = Date.now();
    const merge = key !== '' && key === lastKey && now - lastAt < 900;
    set({ past: merge ? past : [...past.slice(-99), level], future: [], lastKey: key, lastAt: now });
    replaceLevel(draft);
    if (dropped.hotspots.length || dropped.rooms.length) {
      const parts: string[] = [];
      if (dropped.hotspots.length) parts.push(`${dropped.hotspots.length === 1 ? 'hotspot' : 'hotspots'}: ${dropped.hotspots.join(', ')}`);
      if (dropped.rooms.length) parts.push(`${dropped.rooms.length === 1 ? 'map room' : 'map rooms'}: ${dropped.rooms.join(', ')}`);
      tell('Also removed', `Removed ${parts.join('; ')} because they depended on what you deleted. Use Undo to bring them back.`);
    }
  },
  editView: (fn, key) => {
    const id = useGameStore.getState().play.viewId;
    get().edit((l) => { const v = l.views.find((x) => x.id === id); if (v) fn(v); }, key);
  },
  undo: () => {
    const { past, future } = get(), { level, replaceLevel } = useGameStore.getState();
    const prev = past.at(-1);
    if (!prev || !level) return;
    set({ past: past.slice(0, -1), future: [level, ...future], lastKey: '' });
    replaceLevel(prev);
  },
  redo: () => {
    const { past, future } = get(), { level, replaceLevel } = useGameStore.getState();
    if (!future.length || !level) return;
    set({ past: [...past, level], future: future.slice(1), lastKey: '' });
    replaceLevel(future[0]);
  },
  resetFor: () => set({ tab: 'scene', selection: null, puzzleId: null, drawing: false, hidden: new Set(), past: [], future: [], lastKey: '' }),
}));

// A different room means a different history.
useGameStore.subscribe((s, p) => { if (s.assets !== p.assets) useEditorStore.getState().resetFor(); });
