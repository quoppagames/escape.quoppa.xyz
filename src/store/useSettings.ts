import { useReducedMotion } from 'framer-motion';
import { create } from 'zustand';

/** What the player has chosen, and only that. A setting nobody has touched keeps following its default. */
export interface Choices { moving?: boolean; captionsLeave?: boolean }

const KEY = 'quoppa-settings';
/** Anything that is not a plain yes or no is ignored, so a damaged entry never breaks the site. */
export function readChoices(raw: string | null): Choices {
  let saved: unknown;
  try { saved = JSON.parse(raw ?? 'null'); } catch { return {}; }
  const o = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  return { ...(typeof o.moving === 'boolean' && { moving: o.moving }), ...(typeof o.captionsLeave === 'boolean' && { captionsLeave: o.captionsLeave }) };
}
const load = () => { try { return readChoices(localStorage.getItem(KEY)); } catch { return {}; } };

interface Settings { choices: Choices; open: boolean; choose: (c: Choices) => void; show: (open: boolean) => void }
export const useSettings = create<Settings>((set, get) => ({
  choices: load(), open: false,
  choose: (c) => {
    const choices = { ...get().choices, ...c };
    try { localStorage.setItem(KEY, JSON.stringify(choices)); } catch { /* only forgets */ }
    set({ choices });
  },
  show: (open) => set({ open }),
}));

/** The home page moves, unless the player or their device asks it not to. What the player says here counts for more than the device. */
export const useMoving = () => { const less = useReducedMotion(), chosen = useSettings((s) => s.choices.moving); return chosen ?? !less; };
/** Captions wait for a click, unless the player would rather have them leave. */
export const useCaptionsLeave = () => useSettings((s) => s.choices.captionsLeave ?? false);
