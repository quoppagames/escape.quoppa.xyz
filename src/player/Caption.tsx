import { motion } from 'framer-motion';
import { forwardRef, useEffect, useRef } from 'react';
import { useGameStore } from '../store/useGameStore';
import { useCaptionsLeave, useSettings } from '../store/useSettings';

/** Long enough to read twice without hurrying. */
const readingTime = (text: string) => Math.min(16_000, 3200 + text.length * 62);

/** What somebody says, written on the scene like a film caption. It waits for a click, so nobody has to read in a hurry, unless the player would rather have it leave by itself. */
interface Props { text: string; speaker?: string; face?: string; more: boolean; high: boolean }
export const Caption = forwardRef<HTMLButtonElement, Props>(function Caption({ text, speaker, face, more, high }, ref) {
  const dismiss = useGameStore((s) => s.dismissDialogue), leaves = useCaptionsLeave(), held = useRef(false);
  useEffect(() => {
    if (!leaves) return;
    let left = readingTime(text), last = performance.now();
    const t = window.setInterval(() => {
      const now = performance.now(), s = useGameStore.getState();
      // Nothing runs out while the player is reading something else, or holding the pointer on the words.
      const busy = held.current || document.hidden || s.activePuzzle || s.inspecting || s.journalOpen || s.mapOpen || s.chapterOpen || s.introOpen || s.hintOpen || useSettings.getState().open;
      if (!busy) left -= now - last;
      last = now;
      // Only once: this line is still here while it fades, and must not take the next one with it.
      if (left <= 0) { clearInterval(t); dismiss(); }
    }, 200);
    return () => clearInterval(t);
  }, [text, leaves, dismiss]);
  return (
    <motion.button ref={ref} initial={{ opacity: 0, y: high ? -8 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.28 }} onClick={dismiss} data-testid="dialogue"
      onPointerEnter={(e) => { held.current = e.pointerType === 'mouse'; }} onPointerLeave={() => { held.current = false; }}
      className={`caption pointer-events-auto relative flex max-w-3xl items-center gap-4 px-7 py-2 font-note text-[21px] leading-snug text-ivory phone:gap-3 phone:px-4 phone:py-1.5 phone:text-[17px] ${face ? 'text-left' : 'text-center'}`}>
      {face && <img src={face} alt="" className="size-[72px] phone:size-13 shrink-0 rounded-full border border-ivory/25 object-cover shadow-[0_6px_18px_#000]" />}
      <span>{speaker && <b className="mr-2.5 font-display text-[.72em] font-medium tracking-[.14em] text-brass-lit uppercase">{speaker}</b>}{text}{more && <i aria-hidden className="ml-2 inline-block animate-pulse text-[.8em] text-brass-lit not-italic">▾</i>}</span>
    </motion.button>
  );
});
