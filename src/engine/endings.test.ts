import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseLevel, type LevelDefinition } from '../types/level.schema';
import { endingId, endingProblem, MAIN, possibleEndings } from './endings';
import { initialPlay } from './logic';
import { addEnding, clearEndings, openProgress, readEndings } from './progress';

const polygon = [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }], win = { type: 'winGame' };
const is = (flag: string, value: unknown = true) => ({ type: 'flagEquals', flag, value }), set = (flag: string, value: unknown = true) => ({ type: 'setFlag', flag, value }), go = (viewId: string) => ({ type: 'navigateToView', viewId });
/** One thing to click: what it needs, and what it does. */
const thing = (id: string, when: unknown[], ...then: unknown[]) => ({ id, label: id, polygon, rules: [{ id: 'r', when, then }] });
const view = (id: string, hotspots: unknown[], more = {}) => ({ id, name: id, layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'a.png' }], hotspots, ...more });
const ending = (id: string, ...when: unknown[]) => ({ id, when, title: id });
function room(views: unknown[], endings: unknown[], more = {}): LevelDefinition {
  const r = parseLevel({ schemaVersion: 1, id: 't', title: 'T', startView: 'hall', views, victory: { title: 'Out', endings }, ...more });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.level;
}
const door = thing('door', [], win);

describe('the endings somebody can get', () => {
  it('has only the main one where there is no other', () => expect(possibleEndings(room([view('hall', [door])], []))).toEqual([MAIN]));
  it('has none while the room cannot be won', () => {
    const level = room([view('hall', [thing('lamp', [], set('lit'))])], [ending('light', is('lit'))]);
    expect(possibleEndings(level)).toEqual([]);
    expect(endingProblem(level, 'light')).toBeUndefined();
  });
  it('has one for something that can be done or left', () => expect(possibleEndings(room([view('hall', [thing('lamp', [], set('lit')), door])], [ending('light', is('lit'))]))).toEqual(['light', MAIN]));
  it('leaves out the main one when the others cover everything', () => {
    const level = room([view('hall', [thing('lamp', [], set('lit')), door])], [ending('light', is('lit')), ending('dark', is('lit', false))]);
    expect(possibleEndings(level)).toEqual(['light', 'dark']);
    expect(endingProblem(level, MAIN)).toContain('always fits');
  });
  it('leaves out the main one when a choice has to be made in the place before', () => {
    const choose = ['a', 'b'].map((x) => thing(x, [], set('chosen'), set(`chose_${x}`), go('dawn')));
    const level = (back: unknown[]) => room([view('hall', [thing('bed', [is('chosen')], go('dawn')), thing('table', [], go('table'))]), view('table', choose), view('dawn', [door, ...back])], ['a', 'b'].map((x) => ending(x, is(`chose_${x}`))));
    expect(possibleEndings(level([]))).toEqual(['a', 'b']);
    // Going back to choose again does not open a way around the choice.
    expect(possibleEndings(level([thing('stairs', [], go('hall'))]))).toEqual(['a', 'b']);
  });
  it('finds an ending that another one always hides', () => {
    const level = room([view('hall', [thing('lamp', [], set('lit')), thing('bell', [], set('rung')), door])], [ending('light', is('lit')), ending('both', is('lit'), is('rung'))]);
    expect(possibleEndings(level)).toEqual(['light', MAIN]);
    expect(endingProblem(level, 'both')).toContain('above it');
    level.victory.endings.reverse();
    expect(possibleEndings(level)).toEqual(['both', 'light', MAIN]);
  });
  it('finds an ending that nothing in the room leads to', () => {
    const level = room([view('hall', [thing('lamp', [], set('lit')), door])], [ending('typo', is('litt'))]);
    expect(possibleEndings(level)).toEqual([MAIN]);
    expect(endingProblem(level, 'typo')).toContain('nothing in the room');
  });
  it('knows what the winning rule itself needs and sets, in its order', () => {
    const exits = [thing('front', [is('calm')], set('left_by_front'), win), thing('back', [], win, set('left_by_back'))], start = { flags: { calm: false } };
    expect(possibleEndings(room([view('hall', [thing('tea', [], set('calm')), ...exits])], [ending('front', is('left_by_front')), ending('back', is('left_by_back'))], start))).toEqual(['front', 'back']);
  });
  it('follows puzzles, things, clues and recipes', () => {
    const more = {
      items: ['bow', 'bit', 'key'].map((id) => ({ id, name: id, icon: 'x.png' })), combinations: [{ id: 'c', ingredients: ['bow', 'bit'], result: 'key' }], journal: { clues: [{ id: 'ink', title: 'Ink', text: 'Wet.' }] },
      puzzles: [{ id: 'safe', type: 'keypad', title: 'Safe', solution: '12', onSolve: [{ type: 'addClue', clueId: 'ink' }] }, { id: 'vault', type: 'keypad', title: 'Vault', solution: '34', onSolve: [] }],
    };
    const has = (itemId: string) => ({ type: 'hasItem', itemId }), solved = (puzzleId: string) => ({ type: 'puzzleSolved', puzzleId });
    const all = [thing('box', [], { type: 'giveItem', itemId: 'bow' }, { type: 'giveItem', itemId: 'bit' }), thing('safe', [], { type: 'openPuzzle', puzzleId: 'safe' }), door];
    expect(possibleEndings(room([view('hall', all)], [ending('key', has('key')), ending('clue', { type: 'clueFound', clueId: 'ink' }), ending('bow', has('bow')), ending('vault', solved('vault'))], more))).toEqual(['key', 'clue', 'bow', MAIN]);
  });
  it('follows what happens on the way in, and a win there', () => {
    const level = room([view('hall', [], { nav: { left: 'yard' } }), view('yard', [], { onEnter: [{ id: 'r', when: [], then: [set('seen'), win] }] })], [ending('seen', is('seen'))]);
    expect(possibleEndings(level)).toEqual(['seen']);
  });
  it('travels by the plan only to where the player has been', () => {
    const map = { travel: true, rooms: [{ id: 'a', name: 'Hall', polygon, viewIds: ['hall'] }, { id: 'b', name: 'Yard', polygon, viewIds: ['yard'] }] };
    const views = (way: unknown[]) => [view('hall', [thing('gate', [], set('opened'), go('yard')), ...way]), view('yard', [thing('well', [], set('wet')), door])], endings = [ending('wet', is('wet')), ending('dry', is('opened'))];
    expect(possibleEndings(room(views([]), endings, { map }))).toEqual(['wet', 'dry']);
  });
  it('does not claim anything about what it cannot follow', () => {
    const level = room([view('hall', [thing('box', [], { type: 'giveItem', itemId: 'key' }), door])], [ending('held', { type: 'itemEquipped', itemId: 'key' })], { items: [{ id: 'key', name: 'Key', icon: 'x.png' }] });
    expect(possibleEndings(level)).toEqual(['held', MAIN]);
  });
  it('names the ending that the scorecard shows', () => {
    const level = room([view('hall', [door])], [ending('light', is('lit'))]), s = initialPlay(level);
    expect(endingId(level, s)).toBe(MAIN);
    expect(endingId(level, { ...s, flags: { lit: true } })).toBe('light');
  });
});

describe('the endings somebody has found', () => {
  const kept = new Map<string, string>();
  beforeEach(() => { kept.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }); });
  it('are remembered once each, for one room, and stay when somebody plays again', () => {
    for (const id of ['light', MAIN, 'light']) addEnding('one', id);
    const level = room([view('hall', [door])], []), save = openProgress('one', level);
    save.commit({ play: initialPlay(level), elapsed: 1, hintsUsed: {}, unread: [], log: [] });
    save.commit(null);
    expect(readEndings('one')).toEqual(['light', MAIN]);
    expect(readEndings('two')).toEqual([]);
    clearEndings('one');
    expect(readEndings('one')).toEqual([]);
  });
  it('are empty when the browser kept something else, or nothing may be stored', () => {
    for (const x of ['{', '3', '{"a":1}']) { kept.set('quoppa-endings:one', x); expect(readEndings('one')).toEqual([]); }
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    addEnding('one', 'light');
    expect(readEndings('one')).toEqual([]);
  });
});
