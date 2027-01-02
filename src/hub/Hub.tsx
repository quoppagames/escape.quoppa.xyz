import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, FolderOpen, Link, Pencil, Play, RotateCcw, Trash2, WandSparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../audio/AudioManager';
import { createBlankRoom } from '../engine/blank';
import { ImportError, importJson, importZip, type Imported } from '../engine/bundle';
import { formatTime, initialPlay } from '../engine/logic';
import { openProgress } from '../engine/progress';
import { Stage } from '../player/Stage';
import { useGameStore } from '../store/useGameStore';
import { BUILT_IN, loadCartridge, roomPath, useLibrary, type Loaded } from '../store/useLibrary';
import { ask } from '../ui/Ask';
import { Diagnostics, type Problem } from '../ui/Diagnostics';
import { Modal } from '../ui/Modal';
import { Architect } from './Architect';
import { Shelf } from './Shelf';

export function Hub() {
  const loadLevel = useGameStore((s) => s.loadLevel);
  const { mine, selected, select, refresh, add, remove } = useLibrary();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [listed, setListed] = useState(false), [inserting, setInserting] = useState(false);
  const [architect, setArchitect] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null), [notes, setNotes] = useState<{ key: string; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null), depth = useRef(0), taken = useRef(false);
  const still = useReducedMotion();

  const fail = (e: unknown) => setProblem({ message: (e as Error).message, details: e instanceof ImportError ? e.details : [] });
  // A browser that blocks storage still gets the built-in rooms.
  useEffect(() => { refresh().catch(() => {}).finally(() => setListed(true)); }, [refresh]);

  const rooms = useMemo(() => [...BUILT_IN, ...mine], [mine]);
  const room = rooms.find((r) => r.key === selected);
  const ready = loaded?.key === selected ? loaded : null;
  const slot = useMemo(() => ready && openProgress(ready.key, ready.level), [ready]);
  const place = slot?.from;
  const chapters = place && ready ? ready.level.chapters : [], at = chapters.findIndex((c) => c.id === place?.play.chapter);
  // A chapter with words of its own above it goes by its title, not by a number.
  const chapter = chapters[at]?.above ? chapters[at].title : chapters.length && !chapters[0].above ? `Chapter ${Math.max(0, at) + 1}` : '';
  useEffect(() => {
    if (!listed) return;
    let gone = false, mineNow: Loaded | null = null;
    loadCartridge(selected).then((l) => { if (gone) l.assets.dispose(); else setLoaded((mineNow = l)); }, (e) => { if (!gone) fail(e); });
    // The game takes ownership of the files once a room is entered.
    return () => { gone = true; if (mineNow && !taken.current) mineNow.assets.dispose(); };
  }, [selected, listed]);

  const enter = (mode: 'play' | 'edit') => {
    if (!ready || inserting) return;
    audio.unlock(); audio.ui('drawer');
    const go = () => { taken.current = true; loadLevel(ready.level, ready.assets, mode, ready.key.startsWith('/') ? null : ready.key, mode === 'play' ? ready.key : undefined); };
    if (still) return go();
    setInserting(true);
    window.setTimeout(go, 480);
  };
  const startAgain = async () => {
    if (!ready || !await ask({ title: 'Start this room again?', body: 'You will lose your place, your things and your time.', confirm: 'Start again', danger: true })) return;
    if (!slot?.commit(null)) {
      setLoaded({ ...ready });
      setNotes({ key: ready.key, text: 'Another tab changed this save. Review the latest progress before starting again.' });
      return;
    }
    enter('play');
  };
  const choose = (key: string) => { if (inserting || key === selected) return; audio.unlock(); audio.ui('click'); select(key); };
  const copyLink = async (key: string) => {
    const url = window.location.origin + roomPath(key);
    try { await navigator.clipboard.writeText(url); setCopied(key); window.setTimeout(() => setCopied(null), 2200); }
    catch { setNotes({ key, text: `Your browser blocked copying. The link is ${url}` }); }
  };
  const create = () => { const r = createBlankRoom(); audio.unlock(); audio.ui('drawer'); loadLevel(r.level, r.assets, 'edit'); };
  const keep = async (r: Imported) => {
    let key: string;
    try { key = await add(r.level, r.assets); await refresh(); }
    catch {
      // Storage is full or blocked: the room can still be played now.
      if (await ask({ title: 'This room could not be saved', body: 'This browser has no space for it or blocks storage. You can still play it now.', confirm: 'Play now' })) loadLevel(r.level, r.assets, 'play');
      else r.assets.dispose();
      return;
    }
    r.assets.dispose();
    select(key);
    setNotes(r.notes.length ? { key, text: r.notes.join(' ') } : null);
    audio.unlock(); audio.ui('drawer');
  };
  const openFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try { await keep(/\.json$/i.test(f.name) ? importJson(await f.text()) : await importZip(f)); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const discard = async () => {
    if (room && await ask({ title: `Delete "${room.title}"?`, body: 'It is removed from this browser for good. Export a .zip from the editor first if you want to keep it.', confirm: 'Delete room', danger: true })) await remove(room.key).catch(fail);
  };

  const backdrop = useMemo(() => {
    if (!loaded) return null;
    const { level } = loaded, v = level.views.find((x) => x.id === level.startView) ?? level.views[0];
    return { view: { ...v, hotspots: [], lighting: { ...v.lighting, vignette: 0.35, dust: 1 } }, play: initialPlay(level) };
  }, [loaded]);

  return (
    <main className="relative h-full overflow-y-auto overflow-x-hidden bg-obsidian"
      onDragEnter={(e) => { e.preventDefault(); depth.current++; setOver(true); }} onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => { if (--depth.current <= 0) { depth.current = 0; setOver(false); } }}
      onDrop={(e) => { e.preventDefault(); depth.current = 0; setOver(false); void openFile(e.dataTransfer.files[0]); }}>
      <div className="fixed inset-0">
        <AnimatePresence initial={false}>
          {ready && backdrop && <motion.div key={ready.key} className="absolute inset-0" initial={{ opacity: 0, scale: 1.05 }} animate={{ opacity: 1, scale: inserting ? 1.08 : 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1] }}><Stage cover view={backdrop.view} play={backdrop.play} assets={ready.assets} /></motion.div>}
        </AnimatePresence>
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#07080bf2_0%,#07080bc7_30%,#07080b33_62%,#07080b8c),linear-gradient(0deg,#07080bfa_8%,transparent_56%)]" />
      </div>

      <div className="pointer-events-none relative z-10 flex min-h-full flex-col justify-between gap-6 px-8 py-6 lg:px-14 lg:py-8 [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_ul]:pointer-events-auto">
        <header className="flex flex-wrap items-center gap-3">
          <img src="/favicon.svg" alt="" className="size-9" />
          <span className="font-display text-lg font-bold">Quoppa Escape Studio</span>
          <nav aria-label="Add a room" className="ml-auto flex gap-2">
            <button className="btn glass hover:text-brass-lit" onClick={() => setArchitect(true)}><WandSparkles size={16} className="text-brass" />AI Level Architect</button>
            <button className="btn glass hover:text-brass-lit" title="Choose a room file, or drop one anywhere on this page" onClick={() => picker.current?.click()} disabled={busy}><FolderOpen size={16} className="text-brass" />{busy ? 'Unpacking…' : 'Open a Room'}</button>
          </nav>
          <input ref={picker} data-testid="zip-input" type="file" hidden accept=".zip,.json,application/zip,application/json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void openFile(f); }} />
        </header>

        {room && (
          <motion.section key={room.key} className="max-w-[860px]" initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35 }}>
            <h1 className="line-clamp-2 tall:line-clamp-3 font-display text-[clamp(34px,min(5vw,9.4vh),80px)] leading-[1.06] font-bold [overflow-wrap:anywhere] text-ivory [text-shadow:0_4px_40px_#000]">{room.title}</h1>
            {room.description && <p className="mt-4 line-clamp-4 max-w-[500px] font-note text-[clamp(17px,1.3vw,22px)] leading-[1.45] text-ivory/85">{room.description}</p>}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button className="btn-brass h-12 px-7 text-[15px]" disabled={!ready || inserting} onClick={() => enter('play')}><Play size={17} fill="currentColor" />{place ? 'Continue' : 'Play'}</button>
              {place && <button className="btn h-12 border border-ivory/20 bg-black/35 px-5 text-[15px] backdrop-blur hover:border-brass hover:text-brass-lit" disabled={inserting} onClick={startAgain}><RotateCcw size={16} />Start again</button>}
              <button className="btn h-12 border border-ivory/20 bg-black/35 px-5 text-[15px] backdrop-blur hover:border-brass hover:text-brass-lit phone:hidden" disabled={!ready || inserting} onClick={() => enter('edit')}>{room.kind === 'built-in' ? "See how it's built" : <><Pencil size={16} />Edit</>}</button>
              {room.kind !== 'built-in' && <button className="icon-btn !size-12 border border-ivory/20 bg-black/35 hover:!text-[#e58b84]" aria-label="Delete room" title="Delete room" disabled={inserting} onClick={discard}><Trash2 size={17} /></button>}
              {room.kind === 'built-in' && <button className="btn h-12 border border-ivory/20 bg-black/35 px-5 text-[15px] backdrop-blur hover:border-brass hover:text-brass-lit" disabled={inserting} onClick={() => void copyLink(room.key)}>{copied === room.key ? <Check size={16} /> : <Link size={16} />}<span aria-live="polite">{copied === room.key ? 'Link copied' : 'Copy link'}</span></button>}
              <span className="ml-2 text-ivory/70">{place ? `${chapter ? `${chapter}, ` : ''}${formatTime(place.elapsed)} played so far` : `About ${room.minutes} minutes, ${room.difficulty}`}</span>
            </div>
            {notes?.key === room.key && <p className="mt-3 text-[13px] text-brass-lit" role="status">{notes.text}</p>}
          </motion.section>
        )}

        <footer>
          <Shelf rooms={rooms} selected={selected} inserting={inserting} onSelect={choose} onPlay={() => enter('play')} onCreate={create} />
          <p className="mt-3 text-[13px] text-mist">Your rooms are saved in this browser and never uploaded. <a href="/credits.txt" target="_blank" rel="noreferrer" className="text-ivory underline decoration-line underline-offset-4 hover:decoration-brass">Art and sound credits</a></p>
        </footer>
      </div>

      <AnimatePresence>
        {over && <motion.div key="drop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm"><p className="rounded-2xl border-2 border-dashed border-brass px-16 py-14 font-display text-3xl font-bold text-brass-lit">Drop the room here</p></motion.div>}
        {architect && <Architect key="ai" onClose={() => setArchitect(false)} onReady={(r) => { setArchitect(false); void keep(r); }} />}
        {problem && (
          <Modal key="err" label="This room could not be opened" onClose={() => setProblem(null)} className="w-[560px] max-w-full p-8">
            <h2 className="mb-4 font-display text-xl font-bold">This room could not be opened</h2>
            <Diagnostics problem={problem} />
          </Modal>
        )}
      </AnimatePresence>
    </main>
  );
}
