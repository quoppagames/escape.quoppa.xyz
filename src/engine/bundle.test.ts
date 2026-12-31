import { beforeAll, describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { createBlankRoom } from './blank';
import { exportZip, importJson, importZip } from './bundle';
import { buildAiPrompt } from './aiPrompt';
import { mapAssets } from './refs';

beforeAll(() => { let n = 0; URL.createObjectURL = () => `blob:test/${++n}`; URL.revokeObjectURL = () => {}; });

describe('bundles', () => {
  it('round-trips a room through .zip', async () => {
    const { level, assets } = createBlankRoom();
    const back = await importZip(await exportZip(level, assets).then((b) => b.arrayBuffer()) as unknown as Blob);
    expect(back.level).toEqual(level); expect(back.notes).toEqual([]);
  });
  it('stamps the export with the studio name', async () => {
    const { level, assets } = createBlankRoom();
    const zip = await JSZip.loadAsync(await (await exportZip(level, assets)).arrayBuffer());
    expect(JSON.parse(await zip.file('level.json')!.async('string')).generator).toBe('Quoppa Escape Studio');
  });
  it('explains a .zip without a level', async () => {
    const z = new JSZip(); z.file('a.txt', 'x');
    await expect(importZip(await z.generateAsync({ type: 'arraybuffer' }) as unknown as Blob)).rejects.toThrow('no level.json');
  });
  it('reads JSON out of a chat reply and draws the missing art', () => {
    const src = mapAssets(createBlankRoom().level, (s) => s.replace('placeholder-', 'https://made.up/'));
    const r = importJson(`Here you go!\n\`\`\`json\n${JSON.stringify(src)}\n\`\`\`\nEnjoy.`);
    expect(r.assets.files.get(r.level.views[0].layers[0].src)!.size).toBeGreaterThan(2000); expect(r.notes[0]).toMatch(/Drew/);
  });
  it('draws what the hands-on puzzles need, and does without the rest', () => {
    const { level } = createBlankRoom(), spot = { id: 's', x: 50, y: 50, rx: 10, ry: 10 }, choices = [{ text: 'A', right: true }, { text: 'B' }];
    const puzzles = [{ id: 'a', type: 'turn', title: 'A', image: 'a.webp' }, { id: 'b', type: 'rub', title: 'B', image: 'b.webp', under: 'c.webp', spots: [spot] }, { id: 'c', type: 'tune', title: 'C', knobs: [{ id: 'k', label: 'Speed', start: 10, answer: 60 }], lines: ['Hello'], sound: 'd.mp3' }, { id: 'd', type: 'tell', title: 'D', steps: [{ id: 's', text: 'Who?', image: 'e.webp', focus: { x: 1, y: 1, zoom: 2 }, choices }] }];
    const { level: { puzzles: [turn, rub, tune, tell] }, assets } = importJson(JSON.stringify({ ...level, puzzles }));
    if (turn.type !== 'turn' || rub.type !== 'rub' || tune.type !== 'tune' || tell.type !== 'tell') throw new Error('Not in order');
    const size = (src: string) => assets.files.get(src)?.size ?? 0;
    expect(size(turn.image)).toBeGreaterThan(2000); expect(size(rub.image)).toBeGreaterThan(size(rub.under)); expect(size(rub.under)).toBeGreaterThan(500);
    expect([tune.sound, tell.steps[0].image, tell.steps[0].focus]).toEqual([undefined, undefined, undefined]);
  });
  it('leaves pictures and sounds that nobody has out of the extras', () => {
    const { level } = createBlankRoom(); level.views[0].onEnter = [{ id: 'r', when: [], then: [{ type: 'dread', sound: 'a.mp3', seconds: 6 }] }];
    const r = importJson(JSON.stringify({ ...level, victory: { report: { pages: [{ id: 'p', heading: 'P', text: 'P', image: 'b.webp' }] } } })).level;
    expect([r.views[0].onEnter[0].then[0], r.victory.report!.pages[0].image]).toEqual([{ type: 'dread', seconds: 6 }, undefined]);
  });
  it('puts the full schema in the prompt', () => { const p = buildAiPrompt('A lighthouse'); expect(p).toContain('A lighthouse'); expect(p).toContain('explicitSolutionText'); });
});
