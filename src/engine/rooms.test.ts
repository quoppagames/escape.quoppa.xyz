import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extOf, mimeOf } from './assets';
import { possibleEndings } from './endings';
import { mapAssets } from './refs';
import { importZip } from './bundle';
import { roomSearch } from './search';
import { parseLevel } from '../types/level.schema';

/** Every room in public/levels must pass these, so a contributed room is checked just by being there. */
const ROOT = 'public/levels';
const slugs = fs.readdirSync(ROOT).filter((d) => fs.existsSync(`${ROOT}/${d}/level.json`));

describe.each(slugs)('%s', (slug) => {
  const parsed = parseLevel(JSON.parse(fs.readFileSync(`${ROOT}/${slug}/level.json`, 'utf8')));
  const dir = `${ROOT}/${slug}`, files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => !f.isDirectory() && f.name !== '.DS_Store').map((f) => `${f.parentPath}/${f.name}`);
  it('has a tidy folder name', () => expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/));
  it('says where its art and sound came from', () => expect(fs.existsSync(`${dir}/CREDITS.txt`) && fs.readFileSync(`${dir}/CREDITS.txt`, 'utf8').trim().length > 0, 'CREDITS.txt').toBe(true));
  it('is under 30 MB', () => expect(files.reduce((n, f) => n + fs.statSync(f).size, 0)).toBeLessThan(30 * 1024 * 1024));
  it('holds only room files', () => expect(files.filter((f) => ![`${dir}/level.json`, `${dir}/CREDITS.txt`].includes(f) && !mimeOf(f))).toEqual([]));
  // Opened directly, an SVG is a page on our own site, so it must not be able to run anything.
  it('has no scripts in its SVG files', () => expect(files.filter((f) => extOf(f) === 'svg' && /<script|<foreignObject|\son\w+\s*=|javascript:|<!ENTITY/i.test(fs.readFileSync(f, 'utf8')))).toEqual([]));
  it('is a valid room', () => expect(parsed.ok ? [] : parsed.errors).toEqual([]));
  if (!parsed.ok) return;
  const level = parsed.level;

  it('has every file it refers to', () => mapAssets(level, (s) => { expect(fs.existsSync(s.startsWith('/') ? `public${s}` : `${ROOT}/${slug}/${s}`), s).toBe(true); return s; }));

  /** The room must be winnable, and never able to get stuck. Every ending that the scorecard counts must be one that somebody can get. */
  const possible = possibleEndings(level);
  it('has no ending that nobody can see', () => expect(level.victory.endings.map((e) => e.id).filter((e) => !possible.includes(e))).toEqual([]));
  it('can be finished from every reachable state', () => {
    const search = roomSearch(level), found = search.run();
    // Random games can miss an ending, so there it only counts if the scorecard would show one that it did not expect.
    expect([...search.ended].filter((e) => !possible.includes(e)), 'endings that were not expected').toEqual([]);
    if (!found.complete) return expect(found.failed && `game ${found.failed.game} is ${found.failed.why} at ${search.key(found.failed.at)}`).toBeUndefined();
    expect(found.wins.length, 'ways to win').toBeGreaterThan(0);
    expect(found.stuck.slice(0, 3).map(search.key), 'states with no way out').toEqual([]);
    expect([...search.ended].sort(), 'endings that somebody can get').toEqual([...possible].sort());
  }, 60_000);
});

/** A packed room next to its folder must open cleanly and hold exactly the same room. */
const zips = fs.readdirSync(ROOT).filter((f) => f.endsWith('.zip'));
describe.each(zips)('%s', (name) => {
  const slug = name.slice(0, -4), dir = `${ROOT}/${slug}`;
  it('imports with nothing missing and matches its folder', async () => {
    const { level, assets, notes } = await importZip(new Blob([fs.readFileSync(`${ROOT}/${name}`)]));
    const source = parseLevel(JSON.parse(fs.readFileSync(`${dir}/level.json`, 'utf8')));
    expect(notes).toEqual([]);
    expect(level).toEqual(source.ok && source.level);
    for (const [path, blob] of assets.files) expect(Buffer.from(await blob.arrayBuffer()).equals(fs.readFileSync(`${dir}/${path}`)), path).toBe(true);
  });
});
