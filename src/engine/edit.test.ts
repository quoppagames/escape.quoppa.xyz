import { describe, expect, it } from 'vitest';
import { levelSchema, parseLevel } from '../types/level.schema';
import { pruneReferences, uniqueId, type Pruned } from './edit';

describe('editing', () => {
  it('makes readable unique ids', () => { expect(uniqueId('Brass Key!', ['brass-key'])).toBe('brass-key-2'); expect(uniqueId('???', [])).toBe('item'); });
  it('keeps a room valid after an item is deleted', () => {
    const level = levelSchema.parse({
      schemaVersion: 1, id: 'l', title: 'L', startView: 'a', items: ['k', 'm', 'n'].map((id) => ({ id, name: id, icon: 'x' })),
      combinations: [{ id: 'c', ingredients: ['k', 'm'], result: 'n' }],
      views: [{ id: 'a', name: 'A', layers: [{ id: 'b', name: 'b', depth: 'background', src: 'x' }], hotspots: [{ id: 'h', label: 'H', polygon: [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }], rules: [
        { id: '1', when: [{ type: 'itemEquipped', itemId: 'k' }], then: [{ type: 'winGame' }] }, { id: '2', when: [], then: [{ type: 'giveItem', itemId: 'k' }, { type: 'giveItem', itemId: 'm' }] }] }] }],
    });
    level.items = level.items.filter((i) => i.id !== 'k');
    const out = pruneReferences(level);
    expect(out.combinations).toEqual([]);
    // The guarded win must go, never become unconditional.
    expect(out.views[0].hotspots[0].rules).toEqual([{ id: '2', when: [], then: [{ type: 'giveItem', itemId: 'm' }] }]);
    expect(parseLevel(out).ok).toBe(true);
  });

  it('drops guarded hotspots, map rooms, hints and report pages when a referenced entity is deleted', () => {
    const box = [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }];
    const level = levelSchema.parse({
      schemaVersion: 1, id: 'l', title: 'L', startView: 'a',
      items: ['k', 'm'].map((id) => ({ id, name: id, icon: 'x' })),
      views: [{
        id: 'a', name: 'Study',
        layers: [{ id: 'b', name: 'b', depth: 'background', src: 'x' }],
        hotspots: [
          { id: 'h-dead', label: 'Secret drawer', polygon: box, visibleWhen: [{ type: 'hasItem', itemId: 'k' }], rules: [] },
          { id: 'h-live', label: 'Box', polygon: box, visibleWhen: [{ type: 'hasItem', itemId: 'm' }], rules: [] },
          { id: 'h-empty', label: 'Door', polygon: box, visibleWhen: [], rules: [] },
        ],
      }],
      map: {
        rooms: [
          { id: 'r-dead', name: 'Cellar', polygon: box, viewIds: ['a'], when: [{ type: 'hasItem', itemId: 'k' }] },
          { id: 'r-live', name: 'Attic', polygon: box, viewIds: ['a'], when: [{ type: 'hasItem', itemId: 'm' }] },
          { id: 'r-empty', name: 'Study', polygon: box, viewIds: ['a'], when: [] },
        ],
        doors: [],
      },
      hints: [
        { id: 'hint-dead', requiredFlagNotSet: 'f1', nudgeText: 'n', explicitSolutionText: 'e', viewIds: ['a'], when: [{ type: 'hasItem', itemId: 'k' }] },
        { id: 'hint-live', requiredFlagNotSet: 'f2', nudgeText: 'n', explicitSolutionText: 'e', viewIds: ['a'], when: [{ type: 'hasItem', itemId: 'm' }] },
        { id: 'hint-empty', requiredFlagNotSet: 'f3', nudgeText: 'n', explicitSolutionText: 'e', viewIds: ['a'], when: [] },
      ],
      victory: {
        title: 'Done', text: '',
        report: {
          title: 'What happened',
          pages: [
            { id: 'p-dead', heading: 'Dead', text: 'x', when: [{ type: 'hasItem', itemId: 'k' }] },
            { id: 'p-live', heading: 'Live', text: 'x', when: [{ type: 'hasItem', itemId: 'm' }] },
            { id: 'p-empty', heading: 'Empty', text: 'x', when: [] },
          ],
        },
      },
    });
    level.items = level.items.filter((i) => i.id !== 'k');
    const dropped: Pruned = { hotspots: [], rooms: [] };
    const out = pruneReferences(level, dropped);

    expect(out.views[0].hotspots.map((h) => h.id)).toEqual(['h-live', 'h-empty']);
    expect(out.map!.rooms.map((r) => r.id)).toEqual(['r-live', 'r-empty']);
    expect(out.hints.map((h) => h.id)).toEqual(['hint-live', 'hint-empty']);
    expect(out.victory.report!.pages.map((p) => p.id)).toEqual(['p-live', 'p-empty']);
    expect(dropped).toEqual({
      hotspots: ['Secret drawer (Study)'],
      rooms: ['Cellar'],
    });
    expect(parseLevel(out).ok).toBe(true);
  });

  it('strips only dead notHasItem conditions and keeps the entry', () => {
    const box = [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }];
    const notK = { type: 'notHasItem' as const, itemId: 'k' };
    const hasK = { type: 'hasItem' as const, itemId: 'k' };
    const hasM = { type: 'hasItem' as const, itemId: 'm' };
    const level = levelSchema.parse({
      schemaVersion: 1, id: 'l', title: 'L', startView: 'a',
      items: ['k', 'm'].map((id) => ({ id, name: id, icon: 'x' })),
      views: [{
        id: 'a', name: 'Study',
        layers: [{ id: 'b', name: 'b', depth: 'background', src: 'x' }],
        hotspots: [
          { id: 'h-keep', label: 'Key spot', polygon: box, visibleWhen: [notK, hasM], rules: [] },
          { id: 'h-drop', label: 'Locked box', polygon: box, visibleWhen: [notK, hasK], rules: [] },
        ],
      }],
      map: {
        rooms: [
          { id: 'r-keep', name: 'Hall', polygon: box, viewIds: ['a'], when: [notK] },
          { id: 'r-drop', name: 'Vault', polygon: box, viewIds: ['a'], when: [notK, hasK] },
        ],
        doors: [],
      },
      hints: [
        { id: 'hint-keep', requiredFlagNotSet: 'f1', nudgeText: 'n', explicitSolutionText: 'e', viewIds: ['a'], when: [notK, hasM] },
        { id: 'hint-drop', requiredFlagNotSet: 'f2', nudgeText: 'n', explicitSolutionText: 'e', viewIds: ['a'], when: [notK, hasK] },
      ],
      victory: {
        title: 'Done', text: '',
        report: {
          title: 'What happened',
          pages: [
            { id: 'p-keep', heading: 'Keep', text: 'x', when: [notK] },
            { id: 'p-drop', heading: 'Drop', text: 'x', when: [notK, hasK] },
          ],
        },
      },
    });
    level.items = level.items.filter((i) => i.id !== 'k');
    const dropped: Pruned = { hotspots: [], rooms: [] };
    const out = pruneReferences(level, dropped);

    expect(out.views[0].hotspots.map((h) => [h.id, h.visibleWhen])).toEqual([['h-keep', [hasM]]]);
    expect(out.map!.rooms.map((r) => [r.id, r.when])).toEqual([['r-keep', []]]);
    expect(out.hints.map((h) => [h.id, h.when])).toEqual([['hint-keep', [hasM]]]);
    expect(out.victory.report!.pages.map((p) => [p.id, p.when])).toEqual([['p-keep', []]]);
    expect(dropped).toEqual({
      hotspots: ['Locked box (Study)'],
      rooms: ['Vault'],
    });
    expect(parseLevel(out).ok).toBe(true);
  });
});
