import { endingId } from '../engine/endings';
import { addEnding } from '../engine/progress';
import { useGameStore } from './useGameStore';

/* Remembers the place in the room being played. Saved on every step, and the clock when the player leaves. */
const saveNow = () => useGameStore.getState().saveProgress();
useGameStore.subscribe((s, p) => {
  if (s.mode !== 'play' || s.progress !== p.progress) return;
  if (s.finished && !p.finished) {
    // At the win and not with the scorecard, so leaving before it appears still counts the ending.
    if (s.level && s.progress) addEnding(s.progress.key, endingId(s.level, s.play));
    if (!s.level?.victory.toBeContinued) { s.progress?.commit(null); return; }
  }
  if (s.play !== p.play || s.hintsUsed !== p.hintsUsed || s.unread !== p.unread || s.log !== p.log || Math.floor(s.elapsed / 10_000) !== Math.floor(p.elapsed / 10_000)) saveNow();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
window.addEventListener('pagehide', saveNow);
