import { lazy, Suspense, useEffect } from 'react';
import { useGameStore } from './store/useGameStore';
import { useLibrary } from './store/useLibrary';
import { Hub } from './hub/Hub';
import { AskHost } from './ui/Ask';
import { SettingsHost } from './ui/Settings';
import { Player } from './player/Player';

const Editor = lazy(() => import('./editor/Editor').then((m) => ({ default: m.Editor })));

export default function App() {
  const mode = useGameStore((s) => s.mode);
  const unsaved = useLibrary((s) => s.saving === 'saving' || s.saving === 'error');
  useEffect(() => {
    if (!unsaved || mode === 'hub') return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved, mode]);
  return (
    <>
      {mode === 'hub' ? <Hub /> : mode === 'play' ? <Player /> : <Suspense fallback={<div className="h-full bg-obsidian" />}><Editor /></Suspense>}
      <SettingsHost />
      <AskHost />
    </>
  );
}
