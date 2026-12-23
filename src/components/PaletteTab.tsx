import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Brush, FolderOpen, LayoutGrid, Lock, LockOpen, Plus, Type, WandSparkles, X } from 'lucide-react';
import { MAX, useApp, useSticky } from '../store';
import { Colour, chroma, luminance, make, oklch, parseFound, readable, rgbToHex } from '../utils/color';
import { extractColorsFromImage } from '../utils/image';
import { ColourCard, View } from './ColourCard';
import { AddChip, Edge, Empty, Menu, Section, Segmented } from './ui';

export type Pic = { url: string; canvas: HTMLCanvasElement } | null;

export function ImagePanel({ pic, close }: { pic: NonNullable<Pic>; close: () => void }) {
  const { add, fill, say } = useApp();
  const [n, setN] = useSticky('image-count', 6), [zoom, setZoom] = useState<'fit' | '1' | '3'>('fit'), [at, setAt] = useState<{ x: number; y: number; hex: string } | null>(null);
  const box = useRef<HTMLCanvasElement>(null), frame = useRef<HTMLDivElement>(null), loupe = useRef<HTMLCanvasElement>(null);
  const colours = useMemo(() => extractColorsFromImage(pic.canvas, n), [pic, n]);
  useEffect(() => { const c = box.current!; c.width = pic.canvas.width; c.height = pic.canvas.height; c.getContext('2d')!.drawImage(pic.canvas, 0, 0); }, [pic]);
  const probe = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect(), w = pic.canvas.width, h = pic.canvas.height;
    const x = Math.min(w - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * w))), y = Math.min(h - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * h)));
    const d = pic.canvas.getContext('2d')!.getImageData(x, y, 1, 1).data, hex = rgbToHex([d[0], d[1], d[2]]);
    const g = loupe.current?.getContext('2d');
    if (g) { g.imageSmoothingEnabled = false; g.fillStyle = '#121212'; g.fillRect(0, 0, 110, 110); g.drawImage(pic.canvas, x - 5, y - 5, 11, 11, 0, 0, 110, 110); g.strokeStyle = '#000'; g.strokeRect(49.5, 49.5, 11, 11); g.strokeStyle = '#fff'; g.strokeRect(50.5, 50.5, 9, 9); }
    const o = frame.current!.getBoundingClientRect();
    setAt({ x: e.clientX - o.left, y: e.clientY - o.top, hex });
    return hex;
  };
  return (
    <div id="image-panel" className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div ref={frame} className="relative w-fit max-w-full self-start"><div tabIndex={zoom === 'fit' ? undefined : 0} aria-label={zoom === 'fit' ? undefined : 'Zoomed image, scroll to move around'} className="max-h-[70vh] max-w-full overflow-auto rounded-lg">
        <canvas ref={box} aria-label="Your image. Click anywhere to pick a colour." className={`block cursor-crosshair ${zoom === 'fit' ? 'max-h-[60vh] max-w-full' : 'max-w-none'}`} style={zoom === 'fit' ? undefined : { width: pic.canvas.width * (+zoom / devicePixelRatio), imageRendering: 'pixelated' }}
          onPointerMove={probe} onPointerLeave={() => setAt(null)} onClick={e => { const hex = probe(e as unknown as React.PointerEvent), r = add([{ hex }]); say(r.added ? `${hex} added to your palette` : `${hex} is already in your palette`); }} /></div>
        <div className={`pointer-events-none absolute z-20 overflow-hidden rounded-xl border-2 border-white bg-canvas ${at ? '' : 'invisible'}`} style={{ left: Math.min(Math.max(0, (at?.x ?? 0) - 55), Math.max(0, (frame.current?.clientWidth ?? 999) - 114)), top: (at?.y ?? 0) > 170 ? at!.y - 165 : (at?.y ?? 0) + 24 }}>
          <canvas ref={loupe} width={110} height={110} className="block" /><p className="num px-2 py-1 text-center text-[13px] font-semibold">{at?.hex}</p>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between"><div><h3 className="h2">Colours in your image</h3><p className="sub">Click the picture to pick an exact pixel, or a swatch to add it.</p></div><button className="icon" aria-label="Close image" onClick={close}><X size={20} /></button></div>
        <Segmented label="Zoom" value={zoom} onChange={setZoom} options={[{ v: 'fit', t: 'Fit' }, { v: '1', t: 'Actual size' }, { v: '3', t: '3×' }]} />
        <label className="flex items-center gap-3 text-sm text-dim"><span className="num w-24 shrink-0">{colours.length} colours</span><input id="extract-count" type="range" min={3} max={16} value={n} onChange={e => setN(+e.target.value)} /></label>
        <div className="flex flex-wrap overflow-hidden rounded-xl">{colours.map(h => <AddChip key={h} hex={h} />)}</div>
        <div className="flex flex-wrap gap-2"><button className="btn btn-main" onClick={() => say(made(fill(colours.map(hex => ({ hex }))), 'your image'))}><WandSparkles size={17} />Generate palette</button>
          <button className="btn" onClick={() => { const r = add(colours.map(hex => ({ hex }))); say(r.added ? `${r.added} colours added` : 'They are all in your palette already'); }}><Plus size={17} />Add to palette</button></div>
      </div>
    </div>
  );
}

/** The message after a palette is generated. */
export const made = (kept: number, from: string) => `New palette from ${from}. ${kept ? `Your ${kept} locked ${kept === 1 ? 'colour' : 'colours'} stayed. ` : ''}Undo brings back the last one.`;

const SORTS: Record<string, (h: string) => number> = {
  light: h => -luminance(h), dark: luminance, vivid: h => -oklch(h)[1],
  hue: h => { const [, c, a] = oklch(h); return c < 0.02 ? 400 + chroma(h).luminance() : a; },
};

/** The colour box and the palette are the same list: edit either and the other follows. */
export function ColourBox({ openFiles }: { openFiles: () => void }) {
  const { palette, set, say, edit } = useApp();
  const show = palette.map(c => c.hex).join(', ');
  const [text, setText] = useState(show), [err, setErr] = useState('');
  const busy = useRef(false), timer = useRef(0), seen = useRef(new Map<string, Colour>());
  useEffect(() => { palette.forEach(c => seen.current.set(c.hex, c)); if (!busy.current) setText(show); }, [palette, show]);
  const sync = (t: string, leaving: boolean) => {
    clearTimeout(timer.current);
    const read = parseFound(t, true), found = read.slice(0, MAX), clear = read.filter(f => f.clear).length;
    if (!found.length && (t.trim() || !leaving)) { if (t.trim() && leaving) setErr('No colours found. Try #3B82F6, rgb(59, 130, 246), C 76 M 47 Y 0 K 4 or navy.'); return !t.trim(); }
    const odd = leaving && t.match(/#[^\s,;]*/g)?.find(x => !parseFound(x).length);
    setErr(odd ? `${odd} is not a colour, so it was left out.` : '');
    if (clear) say(`Transparency removed from ${clear} ${clear === 1 ? 'colour' : 'colours'}. Swatches are always solid.`);
    // Colours that were here before come back with their names, locks and ink builds.
    set(cs => found.map(f => f.hex).join() === cs.map(c => c.hex).join() ? cs
      : found.map(f => { const old = cs.find(c => c.hex === f.hex) ?? seen.current.get(f.hex); return old && !f.name ? old : { ...make(f), ...(old && { id: old.id, locked: old.locked, cmyk: old.cmyk }) }; }), leaving ? '' : 'typed');
    return true;
  };
  return (
    <div className="overflow-hidden rounded-3xl border border-white/15 bg-[#222222] shadow-[0_12px_32px_rgba(0,0,0,.35)]">
      {palette.length > 0 && <div className="flex h-20" role="group" aria-label="Your palette. Select a colour to lock or unlock it.">{palette.map(c => (
        <button key={c.id} aria-pressed={!!c.locked} aria-label={`${c.locked ? 'Unlock' : 'Lock'} ${c.name}`} title={`${c.name} ${c.hex}. ${c.locked ? 'Locked: new palettes keep it.' : 'Click to lock.'}`} onClick={() => edit(c.id, { locked: !c.locked })}
          className="ring-in group relative grid flex-1 place-items-center" style={{ background: c.hex, color: readable(c.hex) }}><Edge hex={c.hex} />{c.locked ? <Lock size={18} aria-hidden /> : <LockOpen size={18} aria-hidden className="opacity-0 group-hover:opacity-70 group-focus-visible:opacity-70" />}</button>))}</div>}
      <div className="flex flex-wrap items-center justify-between gap-x-4 px-6 pt-4 max-sm:px-4">
        <label htmlFor="colour-input" className="text-[15px] font-semibold">Your palette</label>
        <button className="-mr-2 inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm text-dim hover:bg-white/10 hover:text-white pointer-coarse:min-h-11" onClick={openFiles}><FolderOpen size={16} />Open swatch file</button>
      </div>
      <p className="px-6 text-sm text-dim max-sm:px-4">Paste or edit colour codes here. Select a colour above to lock it.</p>
        <textarea id="colour-input" rows={2} value={text} spellCheck={false} aria-invalid={!!err || undefined} aria-describedby={err ? 'colour-error' : undefined}
          placeholder="#3B82F6, rgb(16, 185, 129), C 0 M 72 Y 72 K 6" onFocus={() => { busy.current = true; }}
          onChange={e => { const t = e.target.value; setText(t); setErr(''); clearTimeout(timer.current); timer.current = window.setTimeout(() => sync(t, false), 600); }}
          onBlur={() => { busy.current = false; if (text !== show && sync(text, true)) setText(parseFound(text, true).slice(0, MAX).map(f => f.hex).join(', ')); }}
          className="ring-in block min-h-20 w-full resize-y bg-transparent px-6 pb-5 pt-3 font-mono text-[14px] leading-[1.6] text-white placeholder:text-[#8D94A1] pointer-coarse:text-base max-sm:px-4" />
      {err && <p role="alert" id="colour-error" className="px-6 pb-4 text-sm text-red-300">{err}</p>}
    </div>
  );
}

export function PaletteTab({ n, empty }: { n: number; empty: ReactNode }) {
  const { palette, set } = useApp();
  const [view, setView] = useSticky<View>('view', 'standard'), [more, setMore] = useSticky('more', false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const nameOf = (id: string | number) => palette.find(c => c.id === id)?.name ?? 'Colour';
  return (
    <Section id="Palette" title="Colour Palette" n={n} tools={palette.length > 0 && <>
      <Segmented bare label="Card view" value={view} onChange={setView} options={[
        { v: 'standard', t: 'Standard', icon: <LayoutGrid size={16} /> }, { v: 'artistic', t: 'Artistic', icon: <Brush size={16} /> }, { v: 'type', t: 'Type', icon: <Type size={16} /> }]} />
      <button className="btn" aria-pressed={more} onClick={() => setMore(!more)}>{more ? 'Fewer values' : 'HSB, LAB, OKLCH'}</button>
      <Menu label="Sort" items={[['hue', 'Hue'], ['light', 'Lightest first'], ['dark', 'Darkest first'], ['vivid', 'Most vivid first']]} onPick={k => { const f = SORTS[k]; set(cs => [...cs].sort((a, b) => f(a.hex) - f(b.hex))); }} /></>}>
      {palette.length === 0 ? <Empty here>{empty}</Empty> :
        <DndContext sensors={sensors} collisionDetection={closestCenter} accessibility={{ announcements: {
          onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}`,
          onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)} is over position ${palette.findIndex(c => c.id === over.id) + 1} of ${palette.length}` : undefined),
          onDragEnd: ({ active }) => `${nameOf(active.id)} dropped`,
          onDragCancel: ({ active }) => `Move cancelled. ${nameOf(active.id)} is back where it was.`,
        } }} onDragEnd={({ active, over }) => { if (over && active.id !== over.id) set(cs => arrayMove(cs, cs.findIndex(c => c.id === active.id), cs.findIndex(c => c.id === over.id))); }}>
          <SortableContext items={palette.map(c => c.id)} strategy={rectSortingStrategy}>
            <div id="cards" tabIndex={-1} className="bare grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-6 max-sm:gap-2">{palette.map(c => <ColourCard key={c.id} c={c} view={view} more={more} />)}</div>
          </SortableContext>
        </DndContext>}
    </Section>
  );
}
