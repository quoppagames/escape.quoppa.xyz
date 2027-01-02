import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { usePhone } from './phone';

/** Open dialogs, newest last. Only the top one holds the keyboard. */
const stack: HTMLElement[] = [];

/** Centered dialog: traps focus, closes on Escape or a click outside, restores focus afterwards. */
export function Modal({ label, onClose, children, className = '', bare, fit, closeOnBackdrop = true }: { label: string; onClose?: () => void; children: ReactNode; className?: string; bare?: boolean; fit?: boolean; closeOnBackdrop?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const phone = usePhone(), content = useRef<HTMLDivElement>(null);
  // Locks have a fixed size, so on a phone they shrink until they fit.
  useLayoutEffect(() => {
    const el = content.current;
    if (!el) return;
    const size = () => { el.style.zoom = '1'; if (phone) el.style.zoom = String(Math.min(1, (innerWidth - 24) / el.scrollWidth, (innerHeight - 24) / el.offsetHeight)); };
    size();
    window.addEventListener('resize', size);
    return () => window.removeEventListener('resize', size);
  }, [phone]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const dialog = ref.current!;
    stack.push(dialog);
    dialog.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current?.(); }
      if (e.key !== 'Tab' || stack.at(-1) !== dialog) return;
      const f = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]')];
      if (!f.length) return;
      const at = document.activeElement, edge = e.shiftKey ? f[0] : f[f.length - 1];
      // A focused button that is disabled or removed drops focus onto the page, so bring it back from there too.
      if (!dialog.contains(at) || at!.matches(':disabled') || at === edge || at === dialog && e.shiftKey) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
    };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); stack.splice(stack.indexOf(dialog), 1); before?.focus?.(); };
  }, []);
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-6 backdrop-blur-[6px] phone:p-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onPointerDown={(e) => closeOnBackdrop && e.target === e.currentTarget && onClose?.()}>
      <motion.div ref={ref} tabIndex={-1} role="dialog" aria-modal aria-label={label}
        initial={{ opacity: 0, scale: 0.93, y: 18 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 8 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className={`relative max-h-full outline-none ${bare ? '' : 'glass rounded-xl phone:!max-h-[calc(100dvh-16px)] phone:!max-w-[calc(100vw-16px)] phone:overflow-y-auto'} ${className}`}>
        {onClose && !(phone && bare) && <button className={bare ? 'glass icon-btn absolute top-0 left-full z-10 ml-3 !text-ivory' : 'icon-btn absolute top-3 right-3 z-10'} onClick={onClose} aria-label="Close"><X size={18} /></button>}
        {fit ? <div ref={content}>{children}</div> : children}
      </motion.div>
      {onClose && phone && bare && <button className="glass icon-btn absolute top-2 right-2 z-10 !size-11 !text-ivory" onClick={onClose} aria-label="Close"><X size={20} /></button>}
    </motion.div>
  );
}
