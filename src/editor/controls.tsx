import { Plus, Trash2, Upload } from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { mimeOf, extOf } from '../engine/assets';
import { uniqueId } from '../engine/edit';
import { mapAssets } from '../engine/refs';
import { tell } from '../ui/Ask';
import { useGameStore } from '../store/useGameStore';

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1 block text-xs font-medium text-mist">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-mist/80">{hint}</span>}</label>;
}
export function Text({ value, onChange, area, ...rest }: { value: string; onChange: (v: string) => void; area?: boolean; placeholder?: string; maxLength?: number; 'aria-label'?: string; list?: string; rows?: number }) {
  return area ? <textarea {...rest} rows={rest.rows ?? 3} className="field resize-y" value={value} onChange={(e) => onChange(e.target.value)} /> : <input {...rest} className="field" value={value} onChange={(e) => onChange(e.target.value)} />;
}
export function Select<T extends string>({ value, onChange, options, ...rest }: { value: T | ''; onChange: (v: T) => void; options: readonly (readonly [T | '', string])[]; 'aria-label'?: string }) {
  return <select {...rest} className="field cursor-pointer" value={value} onChange={(e) => onChange(e.target.value as T)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
}
export function Slider({ label, value, min, max, step = 1, onChange, format = String }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <label className="block"><span className="flex justify-between text-xs font-medium text-mist">{label}<span className="font-mono text-ivory">{format(value)}</span></span>
      <input type="range" className="mt-1.5 w-full accent-brass" {...{ min, max, step, value }} onChange={(e) => onChange(Number(e.target.value))} /></label>
  );
}
/**
 * For a box whose text is not always ready to be saved while somebody is typing, such as "4" on the way to "440".
 * It keeps the text as it was typed until they leave. After that it shows what is saved, so undo and opening another puzzle always reach it.
 */
export function useDraft(saved: string, { limit, type, leave }: { /** Cuts text that is too long. */ limit?: (text: string) => string; /** After every key. */ type?: (text: string) => void; /** Once, if anything was typed. */ leave?: (text: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? saved,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { const text = limit ? limit(e.target.value) : e.target.value; setDraft(text); type?.(text); },
    onBlur: () => { if (draft === null) return; setDraft(null); leave?.(draft); },
  };
}
/** Saves a number as soon as it is allowed. One that is too small or too large waits, and becomes the nearest allowed number on leaving. */
export function Num({ label, value, onChange, step = 1, min, max }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number }) {
  const fit = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const box = useDraft(String(Number(value.toFixed(2))), {
    type: (t) => { if (t && fit(Number(t)) === Number(t)) onChange(Number(t)); },
    leave: (t) => { const n = fit(Number(t)); if (t && n !== Number(t) && n !== value) onChange(n); },
  });
  return <Field label={label}><input type="number" className="field font-mono" {...{ step, min, max }} {...box} /></Field>;
}
/** One entry for each line, without the empty ones. */
export const toLines = (text: string, length: number, count: number) => text.split('\n').map((s) => s.trim().slice(0, length)).filter(Boolean).slice(0, count);
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="border-b border-line px-4 py-4"><header className="mb-2.5 flex min-h-7 items-center justify-between"><h3 className="text-[13px] font-semibold text-ivory">{title}</h3>{action}</header>{children}</section>;
}
export const AddButton = ({ label, onClick }: { label: string; onClick: () => void }) => <button className="btn h-7 px-2 text-xs text-brass-lit hover:bg-brass/15" onClick={onClick}><Plus size={14} />{label}</button>;
export const DeleteButton = ({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) => <button className="btn w-full border border-oxblood/40 text-[#e58b84] hover:bg-oxblood/15" onClick={onClick} disabled={disabled}><Trash2 size={15} />{label}</button>;

const ACCEPT = { image: '.png,.jpg,.jpeg,.webp,.svg,.gif', audio: '.mp3,.ogg,.wav,.m4a' };
const LIMIT = 40 * 1024 * 1024;

/** Stores the file with the room and hands back its relative path. */
export function UploadButton({ kind, label, onUploaded, compact }: { kind: 'image' | 'audio'; label: string; onUploaded: (path: string, file: File) => void; compact?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const pick = (f?: File) => {
    if (!f) return;
    if (!mimeOf(f.name)?.startsWith(kind)) return tell('This file type is not supported', `Use ${ACCEPT[kind].replaceAll('.', '').replaceAll(',', ', ')}.`);
    if (f.size > LIMIT) return tell('This file is too large', `${f.name} is over 40 MB. Make it smaller and try again.`);
    const { assets, level } = useGameStore.getState(), used: string[] = [];
    if (level) mapAssets(level, (s) => { used.push(s); return s; });
    const ext = extOf(f.name), dir = kind === 'image' ? 'assets/images/' : 'assets/audio/';
    const name = uniqueId(f.name.replace(/\.[^.]+$/, ''), [...assets.files.keys(), ...used].map((k) => k.replace(/^.*\//, '').replace(/\.[^.]+$/, '')));
    const path = `${dir}${name}.${ext}`;
    assets.add(path, new Blob([f], { type: mimeOf(f.name) }));
    onUploaded(path, f);
  };
  return <><button type="button" className={compact ? 'btn h-7 px-2 text-xs text-brass-lit hover:bg-brass/15' : 'btn-line w-full'} onClick={() => ref.current?.click()}><Upload size={14} />{label}</button>
    <input ref={ref} type="file" hidden accept={ACCEPT[kind]} data-upload={label} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} /></>;
}
export function ImageField({ label, src, onChange }: { label: string; src: string; onChange: (p: string) => void }) {
  const { assets } = useGameStore();
  return <div><span className="mb-1 block text-xs font-medium text-mist">{label}</span><div className="flex items-center gap-3"><img src={assets.resolve(src)} alt="" className="h-14 w-20 shrink-0 rounded-md border border-line bg-obsidian object-contain" /><div className="min-w-0 flex-1"><UploadButton kind="image" label="Replace image" onUploaded={onChange} /></div></div></div>;
}
export function FlagInput({ value, onChange, flags }: { value: string; onChange: (v: string) => void; flags: string[] }) {
  const id = useId();
  return <><input className="field font-mono !text-xs" aria-label="Flag name" list={id} value={value} placeholder="flag_name" onChange={(e) => onChange(e.target.value.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64))} /><datalist id={id}>{flags.map((f) => <option key={f} value={f} />)}</datalist></>;
}
