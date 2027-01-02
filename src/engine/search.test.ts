import { describe, expect, it } from 'vitest';
import { parseLevel } from '../types/level.schema';
import { roomSearch } from './search';

const layers = [{ id: 'bg', name: 'Wall', depth: 'background', src: 'assets/images/a.svg' }];
const spot = (id: string, rules: object[]) => ({ id, label: id, polygon: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], rules: rules.map((r, i) => ({ id: `${id}-${i}`, ...r })) });
const room = (hotspots: object[], extra = {}) => {
  const r = parseLevel({ schemaVersion: 1, id: 'r', title: 'R', startView: 'v', items: [{ id: 'key', name: 'Key', icon: 'assets/images/a.svg' }], views: [{ id: 'v', name: 'V', layers, hotspots }], ...extra });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.level;
};
const taken = { type: 'flagEquals', flag: 'taken', value: true };
const drawer = spot('drawer', [{ when: [taken], then: [] }, { when: [], then: [{ type: 'giveItem', itemId: 'key' }, { type: 'setFlag', flag: 'taken', value: true }] }]);
const door = spot('door', [{ when: [{ type: 'hasItem', itemId: 'key' }], then: [{ type: 'winGame' }] }]);
const well = spot('well', [{ when: [{ type: 'hasItem', itemId: 'key' }], then: [{ type: 'consumeItem', itemId: 'key' }] }]);
/** Enough switches, in any order, that not every state can be tried. */
const switches = Array.from({ length: 15 }, (_, i) => spot(`s${i}`, [{ when: [{ type: 'flagEquals', flag: `f${i}`, value: true }], then: [] }, { when: [], then: [{ type: 'setFlag', flag: `f${i}`, value: true }] }]));
const allOn = switches.map((_, i) => ({ type: 'flagEquals', flag: `f${i}`, value: true }));

describe('searching a room', () => {
  it('finds the way out', () => {
    const bolted = spot('door', [{ when: [allOn[0], { type: 'hasItem', itemId: 'key' }], then: [{ type: 'winGame' }] }]);
    const r = roomSearch(room([switches[0], drawer, bolted])).run();
    expect(r).toMatchObject({ complete: true, stuck: [] });
    expect(r.complete && r.wins).toMatchObject([{ inventory: ['key'], flags: { f0: true } }]);
  });
  it('says when nothing wins', () => expect(roomSearch(room([drawer])).run()).toMatchObject({ complete: true, wins: [] }));
  it('says where a player gets stuck, and what they have', () => {
    const r = roomSearch(room([drawer, door, well])).run();
    expect(r.complete && r.wins).toHaveLength(1);
    expect(r.complete && r.stuck).toMatchObject([{ viewId: 'v', inventory: [], flags: { taken: true } }]);
  });
  it('plays a long room many times over instead', () => {
    const r = roomSearch(room([...switches, spot('door', [{ when: allOn, then: [{ type: 'winGame' }] }])])).run();
    expect(r).toEqual({ complete: false });
  }, 30_000);
  it('says which game got stuck in a long room', () => {
    const r = roomSearch(room(switches)).run();
    expect(r).toMatchObject({ complete: false, failed: { game: 0, why: 'stuck' } });
    expect(!r.complete && Object.values(r.failed!.at.flags)).toEqual(Array(15).fill(true));
  }, 30_000);
});
