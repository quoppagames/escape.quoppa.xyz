import type { Action, Hotspot, LevelDefinition, View } from '../types/level.schema';
import type { AssetStore } from './assets';
import { mapAssets } from './refs';

const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const PALETTES = [['#17352d', '#0d201b', '#3a2117'], ['#2b1d33', '#170f1d', '#2f1c16'], ['#1b2c40', '#0e1825', '#2c2019'], ['#3a1d1c', '#200f0f', '#2a1a12'], ['#33301b', '#1c1a0e', '#2d1d12']];

const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
const DEFS = '<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3cf83"/><stop offset=".5" stop-color="#b9822f"/><stop offset="1" stop-color="#6f4715"/></linearGradient><radialGradient id="l" cx=".5" cy=".28" r=".7"><stop offset="0" stop-color="#ffbf66" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><filter id="s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-opacity=".6"/></filter></defs>';

/** Pick a simple emblem from the words in a name. */
const EMBLEMS: [RegExp, string][] = [
  [/key/i, '<circle cx="0" cy="-26" r="17" fill="none" stroke-width="9"/><path d="M0-8V44M0 26h17M0 40h13" fill="none" stroke-width="9"/>'],
  [/note|letter|paper|page|map|scroll|diary|journal|book|ledger|photo|card/i, '<path d="M-28-40h40l18 18v62h-58zM12-40v18h18M-16-8h32M-16 8h32M-16 24h20" fill="none" stroke-width="6"/>'],
  [/door|gate|exit|hatch/i, '<path d="M-26 44V-20a26 26 0 0 1 52 0v64z" fill="none" stroke-width="7"/><circle cx="13" cy="8" r="4"/>'],
  [/clock|watch|timer/i, '<circle r="38" fill="none" stroke-width="7"/><path d="M0-22V0l16 10" fill="none" stroke-width="6"/>'],
  [/safe|lock|vault|chest|box|crate|drawer|cabinet/i, '<rect x="-36" y="-30" width="72" height="62" rx="6" fill="none" stroke-width="7"/><circle r="13" fill="none" stroke-width="6"/><path d="M0-13V-20M0 13v7M-13 0h-7M13 0h7" stroke-width="5"/>'],
  [/gem|crystal|jewel|diamond|ruby|stone|orb/i, '<path d="M-24-30h48l18 22L0 40-42-8zM-42-8h84M-12-8 0 40 12-8 0-30z" fill="none" stroke-width="5"/>'],
  [/lamp|torch|light|candle|lantern|bulb/i, '<path d="M0-44c22 22 22 40 0 48-22-8-22-26 0-48zM-10 14h20v28h-20z" fill="none" stroke-width="6"/>'],
  [/painting|picture|portrait|mirror|window|frame|poster/i, '<rect x="-40" y="-32" width="80" height="64" fill="none" stroke-width="8"/><path d="m-28 20 18-24 12 14 10-10 16 20z"/>'],
  [/computer|terminal|panel|console|screen|keypad|radio/i, '<rect x="-40" y="-32" width="80" height="52" rx="5" fill="none" stroke-width="7"/><path d="M-22-14 -10-6l-12 8M-2 4h18M-20 38h40" fill="none" stroke-width="6"/>'],
  [/bottle|potion|vial|flask|glass|jar/i, '<path d="M-9-42H9v24l20 40a12 12 0 0 1-11 18h-36a12 12 0 0 1-11-18l20-40zM-20 14h40" fill="none" stroke-width="6"/>'],
];
const emblem = (name: string) => EMBLEMS.find(([r]) => r.test(name))?.[1] ?? '<circle r="30" fill="none" stroke-width="7"/><circle r="9"/><path d="M0-44v12M0 32v12M-44 0h12M32 0h12" stroke-width="7"/>';

function shape(h: Hotspot): string {
  const pts = h.polygon.map((p) => [p.x * 19.2, p.y * 10.8]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.max(0.35, Math.min((x1 - x0) / 130, (y1 - y0) / 130, 2.6)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const p = pts.map((q) => q.map((n) => n.toFixed(1)).join(',')).join(' ');
  return `<g filter="url(#s)"><polygon points="${p}" fill="#241a12" stroke="url(#b)" stroke-width="7" stroke-linejoin="round"/><polygon points="${p}" fill="#ffca7a" fill-opacity=".07"/></g><g transform="translate(${cx} ${cy}) scale(${k})" stroke="url(#b)" fill="#c08a3a" stroke-linecap="round" stroke-linejoin="round">${emblem(h.label)}</g>`;
}
function room(view: View, hotspots: Hotspot[], lit: boolean): string {
  const [wall, dark, floor] = PALETTES[hash(view.id) % PALETTES.length];
  const boards = Array.from({ length: 13 }, (_, i) => `<path d="M960 640 ${i * 480 - 1920} 1080" stroke="#000" stroke-opacity=".35" stroke-width="3"/>`).join('');
  const panels = Array.from({ length: 9 }, (_, i) => `<rect x="${i * 218 + 18}" y="700" width="182" height="120" rx="4" fill="#000" fill-opacity=".18" stroke="#fff" stroke-opacity=".05" stroke-width="3"/>`).join('');
  const motif = Array.from({ length: 66 }, (_, i) => { const r = Math.floor(i / 11), c = i % 11; return `<path transform="translate(${c * 190 + (r % 2 ? 95 : 0)} ${r * 116 + 40})" d="M0-30c20 14 20 34 0 50-20-16-20-36 0-50z" fill="#fff" fill-opacity=".035"/>`; }).join('');
  const base = view.kind === 'closeup'
    ? `<rect width="1920" height="1080" fill="${wall}"/><rect x="60" y="50" width="1800" height="980" rx="14" fill="${dark}" stroke="url(#b)" stroke-opacity=".5" stroke-width="6"/>`
    : `<rect width="1920" height="860" fill="${wall}"/>${motif}<rect y="664" width="1920" height="196" fill="${dark}"/>${panels}<rect y="652" width="1920" height="16" fill="${floor}"/><rect y="856" width="1920" height="224" fill="${floor}"/><g transform="translate(0 216)" clip-path="inset(640px 0 0 0)">${boards}</g><rect y="850" width="1920" height="12" fill="#000" fill-opacity=".5"/>`;
  return svg(1920, 1080, `${DEFS}${base}<rect width="1920" height="1080" fill="url(#l)" opacity="${lit ? 1 : 0.6}"/>${hotspots.map(shape).join('')}`);
}
/** The drawing behind a puzzle, with its parts in it. */
const closeup = (p: { id: string; title: string }, parts: { id: string; label: string; polygon: Hotspot['polygon'] }[]) =>
  room({ id: `${p.id}-scene`, name: p.title, kind: 'closeup', layers: [], hotspots: [], nav: {}, onEnter: [], lighting: { vignette: 0, warmth: 0, dust: 0 } }, parts.map((x) => ({ ...x, cursor: 'inspect', visibleWhen: [], rules: [] })), true);
/** Things with a clear top and bottom, so it shows which way round a piece of the picture is. */
const TILES = Array.from({ length: 40 }, (_, i) => { const x = (i % 8) * 12.5 + 0.6, y = Math.floor(i / 8) * 20 + 1; return { id: `tile-${i}`, label: ['key', 'door', 'lamp', 'bottle', 'note'][(i * 3 + Math.floor(i / 8)) % 5], polygon: [{ x, y }, { x: x + 11.3, y }, { x: x + 11.3, y: y + 18 }, { x, y: y + 18 }] }; });
export const itemIconSvg = (name: string) => svg(256, 256, `${DEFS}<circle cx="128" cy="128" r="104" fill="#1c140d" stroke="url(#b)" stroke-width="9" filter="url(#s)"/><g transform="translate(128 128) scale(1.5)" stroke="url(#b)" fill="#c08a3a" stroke-linecap="round" stroke-linejoin="round">${emblem(name)}</g>`);

const EMPTY = svg(16, 9, '');
const blob = (s: string) => new Blob([s], { type: 'image/svg+xml' });

export interface FillReport { drawn: string[]; dropped: string[] }

/**
 * Make a level playable when its art is missing (AI-written rooms, or a .zip with gaps).
 * Each view gets a drawn room showing its hotspots. Hotspots that come and go get their own layer
 * wired to the same conditions, so a picked-up item disappears from the scene too.
 * Missing audio is simply removed.
 */
export function fillMissingArt(source: LevelDefinition, assets: AssetStore, missing: (src: string) => boolean): { level: LevelDefinition; report: FillReport } {
  const report: FillReport = { drawn: [], dropped: [] };
  // Art drawn a moment ago is never missing, whatever the caller's rule says.
  const isMissing = (src: string) => !report.drawn.includes(src) && missing(src);
  const level = structuredClone(source);
  const put = (name: string, body: string) => { const path = `assets/images/placeholder-${name}.svg`; assets.add(path, blob(body)); report.drawn.push(path); return path; };

  const quiet = (list: Action[]) => list.filter((a) => a.type !== 'playSound' || !isMissing(a.src) || (report.dropped.push(a.src), false)).map((a) => { if (a.type === 'dread' && a.sound && isMissing(a.sound)) { report.dropped.push(a.sound); delete a.sound; } return a; });
  if (level.audio.music && isMissing(level.audio.music.src)) { report.dropped.push(level.audio.music.src); delete level.audio.music; }
  level.audio.ambience = level.audio.ambience.filter((a) => !isMissing(a.src) || (report.dropped.push(a.src), false));
  level.combinations.forEach((c) => (c.actions = quiet(c.actions)));
  level.puzzles.forEach((p) => {
    p.onSolve = quiet(p.onSolve);
    if (p.type === 'clutter' && isMissing(p.image)) p.image = put(`puzzle-${p.id}`, closeup(p, p.targets));
    if (p.type === 'turn' && isMissing(p.image)) p.image = put(`puzzle-${p.id}`, closeup(p, TILES));
    if (p.type === 'rub') {
      // What has to be rubbed out is drawn on the upper picture only.
      const spots = p.spots.map(({ id, x, y, rx, ry, text }) => ({ id, label: text, polygon: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: x + a * rx, y: y + b * ry })) }));
      const missingUnder = isMissing(p.under);
      if (isMissing(p.image)) p.image = put(`puzzle-${p.id}`, closeup(p, spots));
      if (missingUnder) p.under = put(`puzzle-${p.id}-under`, closeup(p, []));
    }
    if (p.type === 'tune' && p.sound && isMissing(p.sound)) { report.dropped.push(p.sound); delete p.sound; }
    if (p.type === 'tell') p.steps.forEach((x) => { if (x.image && isMissing(x.image)) { delete x.image; delete x.focus; } });
    if (p.type === 'note') p.pages.forEach((g) => { if (g.image && isMissing(g.image)) delete g.image; });
  });
  level.victory.report?.pages.forEach((g) => { if (g.image && isMissing(g.image)) delete g.image; });
  level.items.forEach((i) => {
    if (isMissing(i.icon)) i.icon = put(`item-${i.id}`, itemIconSvg(i.name));
    if (i.spin && isMissing(i.spin.src)) delete i.spin;
  });
  level.views.forEach((v) => {
    [...v.onEnter, ...v.hotspots.flatMap((h) => h.rules)].forEach((r) => (r.then = quiet(r.then)));
    const base = v.layers.find((l) => l.depth === 'background') ?? v.layers[0];
    const drawScene = isMissing(base.src);
    if (drawScene) {
      base.src = put(`view-${v.id}`, room(v, v.hotspots.filter((h) => !h.visibleWhen.length), false));
      v.hotspots.filter((h) => h.visibleWhen.length).slice(0, 24 - v.layers.length).forEach((h) => {
        const follow = v.layers.find((l) => l.id === h.layerId) ?? base;
        let id = `art-${h.id}`.slice(0, 60);
        while (v.layers.some((l) => l.id === id)) id += '_';
        v.layers.push({ id, name: h.label, depth: 'midground', src: put(`hotspot-${v.id}-${h.id}`, svg(1920, 1080, DEFS + shape(h))), parallax: follow.parallax, opacity: 1, visible: false, states: [{ when: h.visibleWhen, visible: true }] });
      });
    }
    v.layers.forEach((l) => {
      if (isMissing(l.src)) l.src = put(`empty`, EMPTY);
      l.states.forEach((s, i) => { if (s.src && isMissing(s.src)) s.src = l === base && drawScene ? put(`view-${v.id}-state-${i + 1}`, room(v, v.hotspots.filter((h) => !h.visibleWhen.length), true)) : l.src; });
    });
  });
  if (level.cover && isMissing(level.cover)) level.cover = level.views.find((v) => v.id === level.startView)?.layers[0].src;
  report.drawn = [...new Set(report.drawn)];
  return { level, report };
}

/** Which files does this level need that we do not have? */
export function missingFrom(level: LevelDefinition, has: (src: string) => boolean): string[] {
  const out = new Set<string>();
  mapAssets(level, (s) => { if (!has(s)) out.add(s); return s; });
  return [...out];
}
