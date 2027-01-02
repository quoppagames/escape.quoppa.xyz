import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ClutterPuzzle } from '../../types/level.schema';
import type { AssetStore } from '../../engine/assets';
import { audio } from '../../audio/AudioManager';
import { isTouch, nearest } from '../../ui/phone';

export function Clutter({ puzzle, assets, found, onFind, onSolve }: { puzzle: ClutterPuzzle; assets: AssetStore; found: string[]; onFind: (id: string) => void; onSolve: () => void }) {
  const [miss, setMiss] = useState<{ x: number; y: number; k: number } | null>(null);
  const done = puzzle.targets.every((t) => found.includes(t.id));
  const solve = useRef(onSolve);
  solve.current = onSolve;
  useEffect(() => {
    if (!done) return;
    audio.ui('success');
    const t = window.setTimeout(() => solve.current(), 1100);
    return () => clearTimeout(t);
  }, [done]);
  // Upright, the picture is wider than the screen: start in the middle of it.
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = frame.current!; el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2; }, []);
  const find = (id: string, target?: SVGPolygonElement) => {
    if (target && document.activeElement === target) {
      const next = (target.nextElementSibling ?? target.previousElementSibling) as SVGPolygonElement | null;
      (next ?? target.closest<HTMLElement>('[role="dialog"]'))?.focus();
    }
    audio.ui('pickup');
    onFind(id);
  };
  return (
    <div className="glass w-[min(1180px,calc(100vw-48px),calc((100vh-190px)*16/9))] overflow-hidden rounded-xl phone:w-[calc(100vw-16px)] wide:flex wide:w-fit">
      <div ref={frame} className="tall:overflow-x-auto wide:w-[min(calc(100vw-196px),calc((100dvh-16px)*16/9))] wide:shrink-0">
      <div className="relative aspect-video cursor-crosshair overflow-hidden tall:h-[50dvh]"
        onClick={(e) => {
          const near = isTouch() && nearest(e.currentTarget.querySelectorAll('[data-target]'), e.clientX, e.clientY, 14);
          if (near) return find(near.getAttribute('data-target')!);
          const r = e.currentTarget.getBoundingClientRect(); audio.ui('click'); setMiss({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100, k: Date.now() });
        }}>
        <img src={assets.picture(puzzle.image)} alt={puzzle.title} draggable={false} className="absolute inset-0 size-full object-cover" />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
          {puzzle.targets.filter((t) => !found.includes(t.id)).map((t) => (
            <polygon key={t.id} data-target={t.id} role="button" tabIndex={0} aria-label={t.label}
              points={t.polygon.map((p) => `${p.x},${p.y}`).join(' ')} className="hotspot" vectorEffect="non-scaling-stroke"
              onClick={(e) => { e.stopPropagation(); find(t.id, e.currentTarget); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  find(t.id, e.currentTarget);
                }
              }} />
          ))}
        </svg>
        {puzzle.targets.filter((t) => found.includes(t.id)).map((t) => {
          const xs = t.polygon.map((p) => p.x), ys = t.polygon.map((p) => p.y), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
          return (
            <svg key={t.id} viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute overflow-visible" style={{ left: `${Math.min(...xs) - w * 0.15}%`, top: `${Math.min(...ys) - h * 0.15}%`, width: `${w * 1.3}%`, height: `${h * 1.3}%` }}>
              <motion.ellipse cx="50" cy="50" rx="49" ry="49" fill="rgba(217,155,38,.14)" stroke="#f3c871" strokeWidth="3" vectorEffect="non-scaling-stroke"
                initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 0.55 }} />
            </svg>
          );
        })}
        {miss && <motion.i key={miss.k} className="pointer-events-none absolute size-8 -translate-1/2 rounded-full border border-white/60" style={{ left: `${miss.x}%`, top: `${miss.y}%` }} initial={{ scale: 0.3, opacity: 0.9 }} animate={{ scale: 1.4, opacity: 0 }} transition={{ duration: 0.5 }} />}
      </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3.5 wide:max-h-[calc(100dvh-16px)] wide:w-[178px] wide:flex-col wide:flex-nowrap wide:items-start wide:overflow-y-auto wide:pt-14 wide:pl-4">
        <p className="max-w-64 text-[13px] text-mist">{puzzle.prompt || `Find ${puzzle.targets.length} objects.`}</p>
        <ul className="flex flex-1 flex-wrap justify-end gap-x-5 gap-y-1.5 wide:flex-none wide:flex-col tall:basis-full tall:justify-start">
          {puzzle.targets.map((t) => {
            const got = found.includes(t.id);
            return <li key={t.id} className={`flex items-center gap-1.5 text-[15px] transition-colors ${got ? 'text-brass/70 line-through' : 'text-ivory'}`}>{got && <Check size={15} />}{t.label}</li>;
          })}
        </ul>
      </div>
    </div>
  );
}
