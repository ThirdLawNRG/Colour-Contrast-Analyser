import { RefObject, useRef, useState } from 'react';
import { Pencil, RotateCcw, X } from 'lucide-react';
import { useApp } from '../store';
import { Colour, autoName } from '../utils/color';
import { Commit } from './ui';

export const useRename = () => {
  const { edit } = useApp();
  return (c: Colour, v: string) => {
    const n = v.trim();
    if (!n) edit(c.id, { name: autoName(c.hex), named: false });
    else if (n !== c.name) edit(c.id, { name: n, named: true });
  };
};
/** A colour's name, editable wherever it is shown. Enter saves, Escape cancels, blank goes back to automatic. */
export function EditableName({ c, className = '' }: { c: Colour; className?: string }) {
  const rename = useRename(), [on, setOn] = useState(false), btn = useRef<HTMLButtonElement>(null);
  const done = (keep: boolean, v: string, back: boolean) => { setOn(false); if (keep) rename(c, v); if (back) requestAnimationFrame(() => btn.current?.focus()); };
  if (on) return <input autoFocus aria-label={`New name for ${c.name}`} defaultValue={c.name} maxLength={80} className={`field w-full min-w-24 !px-2 ${className}`} onFocus={e => e.target.select()}
    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); done(true, e.currentTarget.value, true); } if (e.key === 'Escape') { e.preventDefault(); done(false, '', true); } }}
    onBlur={e => on && done(true, e.target.value, false)} />;
  return (
    <button ref={btn} onClick={() => setOn(true)} aria-label={`Rename ${c.name}`} title="Rename" className={`group/n -mx-1 inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-md px-1 text-left hover:bg-white/10 ${className}`}>
      <span className="line-clamp-3 break-words">{c.name}</span><Pencil size={13} aria-hidden className="shrink-0 text-dim opacity-60 group-hover/n:opacity-100" />
    </button>
  );
}
export function RenameAll({ dialog }: { dialog: RefObject<HTMLDialogElement> }) {
  const { palette, set, edit } = useApp(), rename = useRename(), list = useRef<HTMLUListElement>(null);
  const seen = new Set<string>(), twice = new Set<string>();
  palette.forEach(c => { const k = c.name.trim().toLowerCase(); if (seen.has(k)) twice.add(c.name); seen.add(k); });
  const inputs = () => [...(list.current?.querySelectorAll('input') ?? [])];
  return (
    <dialog ref={dialog} aria-labelledby="rename-title" onClick={e => { if (e.target === dialog.current) dialog.current!.close(); }} className="m-auto w-[min(560px,calc(100vw-32px))] rounded-2xl border border-white/15 bg-panel p-0 text-white">
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3"><div><h2 id="rename-title" className="h2">Name your colours</h2><p className="sub">Names appear across the whole page, in mock-ups, exports and shared links. To fill several at once, paste a list with one name per line.</p></div><button className="icon" aria-label="Close" onClick={() => dialog.current!.close()}><X size={20} /></button></div>
        <ul ref={list} className="-m-2 flex max-h-[50vh] flex-col gap-2 overflow-y-auto p-2">{palette.map((c, i) => (
          <li key={c.id} className="flex items-center gap-2.5"
            onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) inputs()[i + 1]?.focus(); }}
            onPaste={e => {
              const names = e.clipboardData.getData('text').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
              if (names.length < 2) return;
              e.preventDefault(); (e.target as HTMLElement).blur();
              set(cs => cs.map((x, j) => (j >= i && names[j - i] ? { ...x, name: names[j - i].slice(0, 80), named: true } : x)));
            }}>
            <span className="size-10 shrink-0 rounded-lg border border-white/20" style={{ background: c.hex }} />
            <Commit label={`Name for ${c.hex}`} value={c.name} className="field flex-1" onLive={v => v.trim() && edit(c.id, { name: v, named: true }, 'name' + c.id)} onCommit={v => rename(c, v)} />
            <span className="num w-16 text-[13px] text-dim">{c.hex}</span>
            <button className="icon" disabled={!c.named} aria-label={`Use the automatic name for ${c.name}`} title="Use the automatic name" onClick={() => rename(c, '')}><RotateCcw size={16} /></button>
          </li>))}</ul>
        {twice.size > 0 && <p className="text-sm text-dim">More than one colour is called {[...twice].slice(0, 3).join(', ')}. Exported code adds a number to tell them apart.</p>}
        <div className="flex justify-between gap-2"><button className="btn" disabled={!palette.some(c => c.named)} onClick={() => set(cs => cs.map(c => ({ ...c, name: autoName(c.hex), named: false })))}>Reset all names</button><button className="btn btn-main" onClick={() => dialog.current!.close()}>Done</button></div>
      </div>
    </dialog>
  );
}
