import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const ID = 'virtual:rooms', FIRST = 'clockmakers-study', SITE = 'https://playtest-monsoon-weir.escape-quoppa-xyz.pages.dev/';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Every folder in public/levels with a level.json becomes a cartridge on the shelf. */
function rooms(): Plugin {
  let dir = '', out = '', building = false;
  const read = () => fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'level.json')))
    .map((d) => {
      const file = path.join(dir, d.name, 'level.json');
      let l;
      try { l = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`${file} is not valid JSON: ${(e as Error).message}`); }
      const cover = l.cover ?? l.views?.[0]?.layers?.[0]?.src ?? '';
      return { slug: d.name, title: l.title ?? d.name, description: l.description ?? '', author: l.author ?? '', difficulty: l.difficulty ?? 'medium', minutes: l.estimatedMinutes ?? 10, cover: cover.startsWith('/') ? cover : `/levels/${d.name}/${cover}` };
    })
    .sort((a, b) => Number(b.slug === FIRST) - Number(a.slug === FIRST) || a.title.localeCompare(b.title));
  /** Every photo used as a layer of a view or to search in, as an address on the site. */
  const scenes = (slug: string) => {
    const l = JSON.parse(fs.readFileSync(path.join(dir, slug, 'level.json'), 'utf8')) as { views?: { layers?: { src?: string; states?: { src?: string }[] }[] }[]; puzzles?: { type?: string; image?: string }[] };
    const all = [...(l.views ?? []).flatMap((v) => v.layers ?? []).flatMap((y) => [y.src, ...(y.states ?? []).map((s) => s.src)]), ...(l.puzzles ?? []).filter((p) => p.type === 'clutter').map((p) => p.image)];
    return [...new Set(all.filter((s): s is string => !!s && !/^(data:|https?:)/.test(s) && /\.(jpe?g|png|webp)$/i.test(s)))].map((s) => (s.startsWith('/') ? s : `/levels/${slug}/${s}`));
  };
  return {
    name: 'quoppa-rooms',
    configResolved(c) { dir = path.join(c.publicDir, 'levels'); out = path.resolve(c.root, c.build.outDir); building = c.command === 'build' && !c.build.ssr && c.mode !== 'test'; },
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    async load(id) {
      if (id !== `\0${ID}`) return undefined;
      const list = read();
      // The shelf shows covers small, so a photo gets a small copy. Drawings are already light and stay sharp.
      if (building) await Promise.all(list.map(async (r) => {
        const file = path.join(dir, '..', r.cover);
        if (!/\.(jpe?g|png|webp)$/i.test(file)) return;
        try {
          const { default: sharp } = await import('sharp');
          const source = await sharp(file).resize(640, 480, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
          if (source.length >= fs.statSync(file).size) return;
          const fileName = `assets/${r.slug}-cover-${createHash('sha256').update(source).digest('hex').slice(0, 8)}.webp`;
          this.emitFile({ type: 'asset', fileName, source });
          r.cover = `/${fileName}`;
        } catch (e) { this.warn(`${r.slug} keeps its full size cover on the shelf: ${(e as Error).message}`); }
      }));
      // Phones get smaller copies of the scenes, listed here so the player knows which exist.
      const small: string[] = [];
      if (building) await Promise.all(list.flatMap((r) => scenes(r.slug)).map(async (src) => {
        const file = path.join(dir, '..', src);
        try {
          const { default: sharp } = await import('sharp');
          const source = await sharp(file).resize(1280, 1280, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 74 }).toBuffer();
          if (source.length > fs.statSync(file).size * 0.8) return;
          this.emitFile({ type: 'asset', fileName: `small${src.replace(/\.\w+$/, '.webp')}`, source });
          small.push(src);
        } catch (e) { this.warn(`${src} has no phone size: ${(e as Error).message}`); }
      }));
      return `export const small = ${JSON.stringify(small.sort())};\nexport default ${JSON.stringify(list)}`;
    },
    /** Search engines get the home page and a link to every room. AI assistants get the same as a short summary. */
    generateBundle() {
      const list = read(), urls = [SITE, ...list.map((r) => `${SITE}room/${r.slug}/`)];
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n` });
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: `# Quoppa Escape Studio

> Play, build and share atmospheric 2.5D escape rooms in your browser. Free, with no account and no code needed.

Rooms run in the browser, and progress is saved on the player's own device. Anyone can build a room in the visual editor, or describe one to an AI assistant and paste the result back. The descriptions below contain no spoilers.

## Rooms

${list.map((r) => `- [${r.title}](${SITE}room/${r.slug}/): ${r.description.replace(/\s+/g, ' ')} About ${r.minutes} minutes, ${r.difficulty}.`).join('\n')}

## Build your own

- [Contributing guide](https://github.com/quoppagames/escape.quoppa.xyz/blob/main/CONTRIBUTING.md): how to make a room and submit it, and the rules for art and sound
- [Room format](https://github.com/quoppagames/escape.quoppa.xyz/blob/main/src/types/level.schema.ts): the schema every level.json must match
- [Source code](https://github.com/quoppagames/escape.quoppa.xyz): the studio is open source under the MIT licence
` });
    },
    /** Chat apps read a page without running it, so every room gets a page of its own with its name and picture. */
    async writeBundle() {
      const home = fs.readFileSync(path.join(out, 'index.html'), 'utf8'), { default: sharp } = await import('sharp');
      // With this file the host says "not found" for a missing address, and still opens the shelf. Without it, it sends the home page as if all were well.
      fs.writeFileSync(path.join(out, '404.html'), home.replace('<title>', '<meta name="robots" content="noindex" />\n    <title>'));
      await Promise.all(read().map(async (r) => {
        const folder = path.join(out, 'room', r.slug), url = `${SITE}room/${r.slug}/`;
        const text: Record<string, string> = { 'og:title': r.title, 'og:description': r.description, description: r.description, 'og:url': url, 'og:image:alt': `The cover of ${r.title}` };
        fs.mkdirSync(folder, { recursive: true });
        try {
          await sharp(path.join(dir, '..', r.cover)).resize(1200, 630, { fit: 'cover' }).flatten({ background: '#0B0D12' }).jpeg({ quality: 82 }).toFile(path.join(folder, 'preview.jpg'));
          text['og:image'] = `${url}preview.jpg`;
        } catch (e) { this.warn(`${r.slug} has no preview picture of its own: ${(e as Error).message}`); }
        const page = home
          .replace(/(<meta (?:name|property)="([^"]+)" content=")[^"]*/g, (all, start: string, name: string) => (text[name] ? start + escape(text[name]) : all))
          .replace(/<title>[^<]*/, () => `<title>${escape(r.title)} | Quoppa Escape Studio`)
          .replace(/(<link rel="canonical" href=")[^"]*/, (_, start: string) => start + url);
        fs.writeFileSync(path.join(folder, 'index.html'), page);
      }));
    },
    configureServer(server) {
      server.watcher.on('all', (_, file) => {
        if (!file.startsWith(dir) || path.basename(file) !== 'level.json') return;
        const mod = server.moduleGraph.getModuleById(`\0${ID}`);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), rooms()],
  build: {
    rollupOptions: {
      output: { manualChunks: { motion: ['framer-motion'], react: ['react', 'react-dom'], data: ['zod', 'jszip', 'zustand'] } },
    },
  },
});
