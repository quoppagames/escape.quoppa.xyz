import type { CSSProperties, ReactNode } from 'react';
import pad from '../assets/paper/spiral-pad.webp';
import sheet from '../assets/paper/spiral-sheet.webp';

/** The spiral notebook a loose page was torn from. Lies under the page and sticks out all round. */
export const SpiralPad = ({ className = '' }: { className?: string }) => <img src={pad} alt="" aria-hidden draggable={false} className={`pointer-events-none absolute -top-[5%] -left-[13%] h-[115%] w-[121%] max-w-none select-none ${className}`} />;

/** A page torn out of a spiral notebook. The writing sits on its lines, and scrolls with them. */
export function SpiralSheet({ children, rule = 31, small, lines = true, className = '', ...rest }: { children: ReactNode; /** Pixels between two lines. */ rule?: number; /** Only as tall as its text. */ small?: boolean; lines?: boolean; className?: string }) {
  return (
    <div className={`spiral-sheet ${small ? 'relative' : 'absolute inset-0'}`} style={{ backgroundImage: `url("${sheet}")`, '--rule': `${rule}px` } as CSSProperties}>
      <div className={`${lines ? 'spiral-lines' : ''} ${small ? 'relative' : 'absolute inset-y-[2.2%] right-[1%] left-[8%] overflow-y-auto'} ${className}`} {...rest}>{children}</div>
    </div>
  );
}
