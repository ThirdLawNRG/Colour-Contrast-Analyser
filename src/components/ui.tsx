import { ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronDown, Copy, FolderOpen, Plus, SwatchBook, WandSparkles } from 'lucide-react';
import { useApp } from '../store';
import { Colour, contrast, readable } from '../utils/color';

export function Segmented<T extends string>({ value, onChange, options, label, bare }: { value: T; onChange: (v: T) => void; label: string; options: { v: T; t: string; icon?: ReactNode }[]; bare?: boolean }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-white/10 bg-well p-1">
      {options.map(o => (
        <button key={o.v} aria-pressed={o.v === value} aria-label={bare ? o.t : undefined} title={bare ? o.t : undefined} onClick={() => onChange(o.v)}
          className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-3 max-sm:px-2.5 text-sm font-medium transition-colors ${o.v === value ? 'bg-[#4A4A4A] text-white' : 'text-dim hover:text-white'}`}>
          {o.icon}{!bare && o.t}
        </button>
      ))}
    </div>
  );
}
/** A hairline for swatches that would otherwise vanish into the dark interface. */
export const Edge = ({ hex }: { hex: string }) => contrast(hex, '#121212') < 1.45 ? <span aria-hidden className="pointer-events-none absolute inset-0 border border-white/30" /> : null;
export function useMedia(q: string) {
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => { const l = matchMedia(q), f = () => setM(l.matches); f(); l.addEventListener('change', f); return () => l.removeEventListener('change', f); }, [q]);
  return m;
}
/** A menu that acts only on Enter or a click, never while arrowing through it. */
export function Menu({ label, items, onPick, end }: { label: string; end?: boolean; items: [string, string][]; onPick: (k: string) => void }) {
  const [open, setOpen] = useState(false), root = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null);
  const opts = () => [...(root.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
  useEffect(() => {
    if (!open) return;
    opts()[0]?.focus();
    const out = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('pointerdown', out);
    return () => removeEventListener('pointerdown', out);
  }, [open]);
  const shut = () => { setOpen(false); btn.current?.focus(); };
  return (
    <div ref={root} className="relative" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={e => {
        if (!open) { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } return; }
        const o = opts(), i = o.indexOf(document.activeElement as HTMLElement);
        const to = { ArrowDown: (i + 1) % o.length, ArrowUp: (i - 1 + o.length) % o.length, Home: 0, End: o.length - 1 }[e.key];
        if (to !== undefined) { e.preventDefault(); o[to].focus(); }
        if (e.key === 'Escape') { e.preventDefault(); shut(); }
      }}>
      <button ref={btn} className="btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(v => !v)}>{label}<ChevronDown size={16} aria-hidden /></button>
      {open && <div role="menu" aria-label={label} className={`absolute right-0 top-full z-40 mt-2 w-56 ${end ? '' : 'max-sm:left-0 max-sm:right-auto'} rounded-xl border border-white/15 bg-raise p-1.5 shadow-2xl`}>
        {items.map(([k, t]) => <button key={k} role="menuitem" tabIndex={-1} onClick={() => { onPick(k); shut(); }} className="ring-in flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-white/10">{t}</button>)}
      </div>}
    </div>
  );
}
/** Holds a draft while typing; commits on Enter or blur, Escape puts the old value back.
    onCommit may return an error message: the draft then stays put, marked invalid, until it is corrected. */
export function Commit({ value, onCommit, onLive, label, className = '', inputMode, size, onError, errorId }: { value: string; onError?: (m: string | null) => void; errorId?: string; size?: number; onCommit: (v: string) => string | void; onLive?: (v: string) => void; label: string; className?: string; inputMode?: 'numeric' }) {
  const [d, setD] = useState(value), [bad, setBad] = useState(false), editing = useRef(false), skip = useRef(false);
  const flag = (m: string | null) => { setBad(!!m); onError?.(m); };
  useEffect(() => { if (!editing.current) { setD(value); flag(null); } }, [value]);
  return (
    <input aria-label={label} value={d} size={size && Math.max(size, d.length)} spellCheck={false} autoComplete="off" inputMode={inputMode} className={className}
      aria-invalid={bad || undefined} aria-describedby={bad ? errorId : undefined}
      onFocus={e => { editing.current = true; e.target.select(); }}
      onChange={e => { setD(e.target.value); onLive?.(e.target.value); }}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') { skip.current = !onLive; e.currentTarget.blur(); }
      }}
      onBlur={() => {
        editing.current = false;
        const err = !skip.current && (d !== value || onLive) ? onCommit(d) : undefined;
        skip.current = false; flag(err || null);
        if (!err) setD(value);
      }} />
  );
}
export function Pick({ label, value, onChange, colours, id }: { label: string; id: string; value: string; onChange: (id: string) => void; colours: Colour[] }) {
  const c = colours.find(x => x.id === value);
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5 text-sm text-dim">{label}
      <span className="flex items-center gap-2">
        <span className="size-10 shrink-0 rounded-lg border border-white/20" style={{ background: c?.hex }} />
        <select id={id} value={value} onChange={e => onChange(e.target.value)} className="field w-full">
          {colours.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </span>
    </label>
  );
}
/** A colour that is not in the palette yet: click to add it. */
export function AddChip({ hex, note, tall }: { hex: string; note?: string; tall?: boolean }) {
  const { add, palette, say } = useApp(), has = palette.some(c => c.hex === hex);
  return (
    <button disabled={has} onClick={() => { const r = add([{ hex }]); say(r.added ? `${hex} added to your palette` : 'Your palette is full'); }}
      aria-label={has ? `${hex} is already in your palette` : `Add ${hex} to your palette`}
      className={`group flex flex-1 basis-14 flex-col justify-between p-2.5 text-left text-xs font-medium !opacity-100 ${tall ? 'min-h-28' : 'min-h-20'}`}
      style={{ background: hex, color: readable(hex) }}>
      <span className="flex justify-between gap-1"><span>{note}</span>{!has && <Plus size={16} aria-hidden />}</span>
      <span className="num">{hex.slice(1)}</span>
    </button>
  );
}
export function CopyBtn({ text, what, className = '' }: { text: string; what: string; className?: string }) {
  const { copy } = useApp();
  return <button className={'icon !size-8 ' + className} aria-label={`Copy ${what}`} title={`Copy ${what}`} onClick={() => copy(text, what)}><Copy size={15} aria-hidden /></button>;
}
/** The page's section heading: light title, optional controls, a rule and a number. */
export function Section({ id, title, n, tools, children }: { id: string; title: string; n: number; tools?: ReactNode; children: ReactNode }) {
  return (
    <section id={'s-' + id} data-section={id} aria-labelledby={'h-' + id} tabIndex={-1} className="bare scroll-mt-[-40px] pt-14 sm:pt-20">
      <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-white/10 pb-6"><h2 id={'h-' + id} className="text-2xl font-light tracking-tight">{title}</h2>{tools}<span aria-hidden className="ml-auto font-mono text-[13px] text-[#8D94A1]">{String(n).padStart(2, '0')}</span></div>
      {children}
    </section>
  );
}
export function Empty({ children, here }: { children: ReactNode; here?: boolean }) {
  const { palette, spin, openFiles, goPalette } = useApp();
  return (
    <div className="panel grid min-h-64 place-content-center justify-items-center gap-5 text-center"><p className="max-w-[46ch] text-base">{children}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {!palette.length && <button className="btn btn-main" onClick={spin}><WandSparkles size={17} />Generate a palette</button>}
        {!here && <button className={palette.length ? 'btn btn-main' : 'btn'} onClick={goPalette}><SwatchBook size={17} />Add my own colours</button>}
        <button className="btn" onClick={openFiles}><FolderOpen size={17} />Open image or file</button>
      </div></div>
  );
}
