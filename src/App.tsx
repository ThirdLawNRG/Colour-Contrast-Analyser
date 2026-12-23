import { useCallback, useEffect, useMemo, useRef, useState, useDeferredValue, memo } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Copy, FolderOpen, Library as LibraryIcon, Link2, Pencil, Redo2, Undo2 } from 'lucide-react';
import { Colour, uid } from './utils/color';
import { Ctx, PrintCtx, Store as AppStore, fromUrl, peek, useSticky, library, previous, useStore } from './store';
import { Mood, generate } from './utils/color';
import { copy as toClipboard, hosted } from './utils/files';
import { readPalette } from './utils/import';
import { usePrint } from './print';
import { extractColorsFromImage, loadImage } from './utils/image';
import { ColourBox, PaletteTab, Pic, made } from './components/PaletteTab';
import { Start, Stream } from './components/Start';
import { ContrastTab } from './components/ContrastTab';
import { Blend } from './components/MixTab';
import { HarmonyTab } from './components/HarmonyTab';
import { VisionTab } from './components/VisionTab';
import { PrintTab } from './components/PrintTab';
import { MockupTab } from './components/MockupTab';
import { ExportTab } from './components/ExportTab';
import { Library } from './components/Library';
import { Logo } from './components/Logo';
import { RenameAll } from './components/Names';
import { Section } from './components/ui';

const TABS = ['Start', 'Palette', 'Contrast', 'Harmonies', 'Blend', 'Vision', 'Print', 'Mock-ups', 'Export'] as const;
type Tab = (typeof TABS)[number];
const TITLES: Record<Tab, string> = { Start: 'How do you want to start?', Palette: 'Colour Palette', Contrast: 'Contrast Matrix', Harmonies: 'Colour Harmonies', Blend: 'Blend & Gradient', Vision: 'Colour Blindness Simulator', Print: 'Print Check', 'Mock-ups': 'Mock-ups', Export: 'Export' };

/** Everything below the palette. It follows a moment behind, so typing and dragging stay quick with big palettes. */
const Tools = memo(({ value, pic, tabs }: { value: AppStore; pic: Pic; tabs: Tab[] }) => (
  <Ctx.Provider value={value}>{tabs.map((t, i) => t === 'Palette' || t === 'Start' ? null : (
    <Section key={t} id={t} title={TITLES[t]} n={i + 1}>
      {t === 'Contrast' && <ContrastTab />}{t === 'Harmonies' && <HarmonyTab />}{t === 'Blend' && <Blend />}{t === 'Vision' && <VisionTab pic={pic} />}{t === 'Print' && <PrintTab />}{t === 'Mock-ups' && <MockupTab />}{t === 'Export' && <ExportTab />}
    </Section>))}</Ctx.Provider>
));

const keepMine = (colours: Colour[]) => library.store([{ id: uid(), name: 'My palette before a shared link', colours }, ...library.list()]);

export function App() {
  const print = usePrint(), store = useStore(), { palette, set, undo, redo, add, fill } = store;
  const [tab, setTab] = useState<Tab>('Start'), [pic, setPic] = useState<Pic>(null), [drag, setDrag] = useState(false);
  const [toast, setToast] = useState<{ m: string; n: number } | null>(null);
  const [mine, setMine] = useState(previous.get);
  const [stream, setStream] = useSticky<Stream>('stream', 'random'), live = useRef(stream); live.current = stream;
  const lib = useRef<HTMLDialogElement>(null), names = useRef<HTMLDialogElement>(null), file = useRef<HTMLInputElement>(null);
  const say = useCallback((m: string) => setToast(t => ({ m, n: (t?.n ?? 0) + 1 })), []);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); } }, [toast]);
  const copy = useCallback(async (text: string, what?: string) => say((await toClipboard(text)) ? `${what ?? text} copied` : 'Copying is blocked here. Select the text and copy it by hand.'), [say]);
  const spin = useCallback(() => {
    const count = peek('count', 5), mood = peek<Mood>('mood', 'any');
    if (palette.length >= count && palette.every(c => c.locked)) return say('Every colour is locked. Unlock one to generate.');
    set(cs => generate(cs, mood, count));
    say('New random palette. Undo brings back the last one.');
  }, [palette, set, say]);
  const tabs = useMemo(() => TABS.filter(t => t === 'Palette' || t === 'Start' || (palette.length > 0 && (t !== 'Blend' || palette.length > 1))), [palette.length]);
  // The nav marks whichever section is crossing the upper part of the window.
  useEffect(() => {
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && setTab((e.target as HTMLElement).dataset.section as Tab)), { rootMargin: '-20% 0px -75% 0px' });
    document.querySelectorAll('[data-section]').forEach(n => io.observe(n));
    return () => io.disconnect();
  }, [tabs]);
  useEffect(() => { const b = document.getElementById('tab-' + tab), n = b?.closest('nav'); if (b && n) n.scrollTo({ left: b.offsetLeft - (n.clientWidth - b.offsetWidth) / 2 }); }, [tab]);

  const open = useCallback(async (f?: File | null, pickOnly = false) => {
    if (!f) return;
    try {
      let found;
      if (/\.ic[cm]$/i.test(f.name)) { const p = await print.load(f); return say(`${p.name} now sets your CMYK values`); }
      if (f.type.startsWith('image/') && !f.type.includes('svg')) {
        const p = await loadImage(f);
        const replace = live.current === 'image';
        setPic(p); setStream('image');
        if (pickOnly) { requestAnimationFrame(() => document.getElementById('image-panel')?.scrollIntoView({ block: 'start' })); return say('Click the picture to pick a colour'); }
        found = extractColorsFromImage(p.canvas, peek('image-count', 6)).map(hex => ({ hex }));
        // Chosen from the image start, a picture makes a new palette. Dropped in at any other time, it adds to yours.
        if (replace && found.length) return say(made(fill(found), 'your image'));
      } else found = await readPalette(f);
      const r = add(found);
      say(r.added ? `${r.added} ${r.added === 1 ? 'colour' : 'colours'} added from ${f.name}` : r.found ? 'Those colours are already in your palette' : `No colours found in ${f.name}`);
    } catch (e) { say(e instanceof Error && e.message ? e.message : 'That file could not be read'); }
  }, [add, fill, say, print.load, setStream]);

  useEffect(() => {
    let depth = 0;
    const hasFile = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => { if (hasFile(e)) { depth++; setDrag(true); } };
    const leave = (e: DragEvent) => { if (hasFile(e) && --depth <= 0) { depth = 0; setDrag(false); } };
    const over = (e: DragEvent) => { if (hasFile(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => { if (hasFile(e)) { e.preventDefault(); depth = 0; setDrag(false); open(e.dataTransfer!.files[0]); } };
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input:not([type=range]):not([type=checkbox]),textarea,select');
    const key = (e: KeyboardEvent) => {
      if (typing(e.target) || lib.current?.open || names.current?.open) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if (e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyG') { e.preventDefault(); spin(); }
    };
    const paste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])][0], text = e.clipboardData?.getData('text');
      // A pasted screenshot works even with the cursor in a box; copied cells carry text too, so text wins there.
      if (f && !(typing(e.target) && text)) { e.preventDefault(); return void open(f, true); }
      if (typing(e.target)) return;
      const r = add(e.clipboardData?.getData('text') ?? '');
      say(r.added ? `${r.added} pasted into your palette` : 'No new colours in what you pasted');
    };
    // A palette link pasted into this same window changes only the hash, so nothing reloads.
    const hash = () => { const l = fromUrl(); if (l.length) { set(() => l); say('Palette opened from the link. Undo returns to yours.'); } };
    const all: [string, any][] = [['hashchange', hash], ['dragenter', enter], ['dragleave', leave], ['dragover', over], ['drop', drop], ['keydown', key], ['paste', paste]];
    all.forEach(([n, f]) => addEventListener(n, f));
    return () => all.forEach(([n, f]) => removeEventListener(n, f));
  }, [open, undo, redo, spin, add, say, set]);

  const value = useMemo<AppStore>(() => ({ ...store, print, say, copy, spin, openFiles: () => file.current!.click(), goPalette: () => { const b = document.getElementById('colour-input'); b?.scrollIntoView({ block: 'center' }); b?.focus({ preventScroll: true }); } }), [store, say, copy, spin, print]);
  const later = useDeferredValue(value);
  const jump = (t: Tab) => { const s = document.getElementById('s-' + t); s?.scrollIntoView(); s?.focus({ preventScroll: true }); };
  return (
    <Ctx.Provider value={value}><PrintCtx.Provider value={print}><MotionConfig reducedMotion="user">
      <button className="btn btn-main skip" onClick={() => { const t = document.getElementById('cards') ?? document.getElementById('main')!; t.scrollIntoView(); t.focus({ preventScroll: true }); }}>Skip to your colours</button>
      <header className="absolute inset-x-0 top-3 z-20 mx-auto flex max-w-[1264px] items-center gap-0.5 px-4 sm:top-4">
        <div className="mr-auto"><Logo palette={palette} size={30} compact /></div>
        <button className="icon" onClick={undo} disabled={!store.canUndo} aria-label="Undo" title="Undo (Ctrl or Cmd Z)"><Undo2 size={18} /></button>
        <button className="icon" onClick={redo} disabled={!store.canRedo} aria-label="Redo" title="Redo (Shift Ctrl or Cmd Z)"><Redo2 size={18} /></button>
        <button className="icon" disabled={!palette.length} onClick={() => names.current!.showModal()} aria-label="Name your colours" title="Name your colours"><Pencil size={17} /></button>
        <button className="icon" onClick={() => lib.current!.showModal()} aria-label="Saved palettes" title="Saved palettes"><LibraryIcon size={18} /></button>
        {hosted ? <button className="icon" onClick={() => copy(palette.map(c => c.hex).join(', '), 'HEX list')} aria-label="Copy all HEX values" title="Copy all HEX values"><Copy size={18} /></button>
          : <button className="icon" onClick={() => copy(location.href, 'Link')} aria-label="Copy a link to this palette" title="Copy a link to this palette"><Link2 size={18} /></button>}
      </header>
      <main id="main" tabIndex={-1} className="bare">
        <div className="mx-auto max-w-[1264px] px-4 pb-10 pt-[clamp(68px,8vh,130px)] sm:pb-14">
          <h1 className="text-center text-[clamp(60px,14vw,112px)] font-semibold leading-[0.87] tracking-[-0.055em]">Craft your<br /><em className="inline-block bg-linear-to-r from-white via-[#D1D5DB] to-[#6B7280] bg-clip-text px-[0.08em] pb-[0.22em] font-serif font-bold tracking-[-0.045em] text-transparent">palette.</em></h1>
          <p className="mx-auto max-w-[37rem] text-center max-sm:text-balance text-lg font-light leading-[1.4] tracking-tight text-dim sm:text-xl">Paste codes or drop an image to instantly generate professional breakdowns and WCAG contrast matrices.</p>
          <Start stream={stream} setStream={setStream} pic={pic} setPic={setPic} openImage={(f, pickOnly) => open(f, pickOnly)}><div className="mt-2.5 md:mt-4"><ColourBox openFiles={value.openFiles} /></div></Start>
          {mine && <div role="status" className="mt-6 flex flex-wrap items-center gap-3 rounded-3xl border border-white/15 bg-raise p-4 text-sm"><span className="flex h-8 w-28 shrink-0 overflow-hidden rounded-md">{mine.map(c => <span key={c.id} className="flex-1" style={{ background: c.hex }} />)}</span><span className="flex-1 basis-52">You opened a palette from a link. Your own palette is safe.</span>
            <button className="btn btn-main" onClick={() => { set(() => mine); previous.clear(); setMine(null); say('Your palette is back. Undo returns to the linked one.'); }}>Restore my palette</button>
            <button className="btn" onClick={() => { const ok = keepMine(mine); if (ok) { previous.clear(); setMine(null); } say(ok ? 'Your palette is in Saved palettes' : 'This browser is blocking storage, so it could not be saved.'); }}>Save it for later</button></div>}
        </div>
        {tabs.length > 2 && <nav aria-label="Sections" className="sticky top-0 z-30 overflow-x-auto bg-canvas/85 backdrop-blur-md [scrollbar-width:none]"><div className="mx-auto flex w-max gap-1 px-3 py-1.5">{tabs.map(t => (
          <button key={t} id={'tab-' + t} aria-current={t === tab ? 'true' : undefined} onClick={() => jump(t)} className={`relative ring-in min-h-11 shrink-0 rounded-full px-4 text-sm transition-colors ${t === tab ? 'text-white' : 'text-dim hover:text-white'}`}>{t === tab && <motion.span layoutId="tab" className="absolute inset-x-0 inset-y-1 -z-10 rounded-full bg-white/10" />}{t}</button>))}</div></nav>}
        <div className="mx-auto max-w-[1264px] px-4 pb-28">
          <PaletteTab n={2} empty="Your palette is empty. Choose a way to start above, paste some colours, or drop an image anywhere." />
          <Tools value={later} pic={pic} tabs={tabs} />
        </div>
        <footer className="mx-auto flex max-w-[1264px] flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 pb-10"><div className="flex w-full flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-white/10 pt-8"><Logo palette={palette} size={34} /><p className="text-sm text-dim">Your colours stay in this browser. Nothing is uploaded.</p></div></footer>
      </main>
      <Library dialog={lib} /><RenameAll dialog={names} />
      <input ref={file} id="file" type="file" className="hidden" accept="image/*,.ase,.aco,.gpl,.swatches,.css,.scss,.less,.svg,.txt,.hex,.json,.csv,.tsv,.icc,.icm" onChange={e => { open(e.target.files?.[0]); e.target.value = ''; }} />
      <AnimatePresence>{drag && <motion.div key="drop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/70 p-6 backdrop-blur-md"><div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-white/60 px-10 py-14 text-center"><FolderOpen size={40} aria-hidden /><p className="text-2xl font-semibold">Drop to pull out the colours</p><p className="text-dim">An image, Adobe, Procreate or GIMP swatches, CSS, or an ICC profile</p></div></motion.div>}</AnimatePresence>
      <div role="status" className={'pointer-events-none fixed inset-x-4 z-50 flex justify-center ' + (tab === 'Contrast' ? 'bottom-28' : 'bottom-5')}><AnimatePresence>{toast && <motion.p key={toast.n} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute bottom-0 rounded-xl bg-white px-4 py-2.5 text-center text-sm font-medium text-[#121212] shadow-2xl">{toast.m}</motion.p>}</AnimatePresence></div>
    </MotionConfig></PrintCtx.Provider></Ctx.Provider>
  );
}
