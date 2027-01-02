import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { currentHint } from '../engine/logic';
import { useGameStore } from '../store/useGameStore';

export function HintPanel() {
  const { level, play, hintOpen, hintsUsed, toggleHint, revealHint } = useGameStore();
  const hint = level && currentHint(level, play);
  const full = hint && hintsUsed[hint.id] === 2;
  return (
    <AnimatePresence>
      {hintOpen && (
        <motion.aside initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ type: 'spring', stiffness: 340, damping: 30 }}
          className="glass absolute top-[68px] right-4 z-40 max-h-[calc(100dvh-84px)] w-[min(320px,calc(35vw-32px))] overflow-y-auto rounded-xl p-5 tall:inset-x-2 tall:w-auto wide:top-2 wide:right-auto wide:left-[62px] wide:max-h-[calc(100dvh-16px)] wide:w-80" aria-label="Hint" data-testid="hint">
          <button className="icon-btn absolute top-2 right-2" onClick={toggleHint} aria-label="Close hint"><X size={16} /></button>
          {hint ? (
            <>
              <p className="pr-7 font-note text-[19px] leading-snug text-ivory">{hint.nudgeText}</p>
              <AnimatePresence mode="wait">
                {full ? <motion.p key="full" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-4 border-t border-line pt-4 text-ivory/90">{hint.explicitSolutionText}</motion.p>
                  : <motion.button key="ask" className="btn-line mt-4 w-full" onClick={revealHint}>Show me the answer</motion.button>}
              </AnimatePresence>
            </>
          ) : <p className="pr-7 text-ivory">You have everything you need. Trust your hands.</p>}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
