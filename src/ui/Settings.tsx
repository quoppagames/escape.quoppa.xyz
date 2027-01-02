import { AnimatePresence } from 'framer-motion';
import { audio } from '../audio/AudioManager';
import { useCaptionsLeave, useMoving, useSettings } from '../store/useSettings';
import { Modal } from './Modal';

/** The settings, opened from the home page or from inside a room. */
export function SettingsHost() {
  const { open, show, choose } = useSettings(), moving = useMoving(), captionsLeave = useCaptionsLeave();
  return (
    <AnimatePresence>
      {open && (
        <Modal key="settings" label="Settings" onClose={() => show(false)} className="w-[460px] max-w-full p-7 phone:p-4">
          <h2 className="pr-8 font-display text-lg font-bold">Settings</h2>
          <div className="mt-4 -mx-3 space-y-1">
            <Switch label="Moving home page" about="The scene drifts, the cartridges lean and titles appear letter by letter." on={moving} onChange={(on) => choose({ moving: on })} />
            <Switch label="Captions leave by themselves" about="Each line goes once there has been time to read it. When this is off, it waits for a click." on={captionsLeave} onChange={(on) => choose({ captionsLeave: on })} />
          </div>
          <p className="mt-4 text-[13px] text-mist">Remembered in this browser.</p>
        </Modal>
      )}
    </AnimatePresence>
  );
}

function Switch({ label, about, on, onChange }: { label: string; about: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} aria-description={about} onClick={() => { audio.ui('click'); onChange(!on); }} className="flex w-full items-center gap-4 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-white/6">
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-ivory">{label}</span><span className="mt-0.5 block text-[13px] text-mist">{about}</span></span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${on ? 'border-brass bg-brass' : 'border-mist/60 bg-obsidian'}`}><span className={`absolute top-[3px] left-[3px] size-4 rounded-full transition-transform ${on ? 'translate-x-5 bg-obsidian' : 'bg-mist'}`} /></span>
    </button>
  );
}
