import { memo, useMemo, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { motion } from 'motion/react';
import { ChevronDown, ChevronUp, GripHorizontal, Lock, LockOpen, RotateCcw, Trash2 } from 'lucide-react';
import { useApp, useSticky } from '../store';
import { CMYK, Colour, autoName, chroma, cmykOf, contrast, hexToRgb, hsb, lab50, level, normaliseHex, oklchText, ratioText, readable, rgbToHex, uiLevel } from '../utils/color';
import { Badge } from './Badge';
import { Commit, CopyBtn, Edge, Segmented, useMedia } from './ui';

export type View = 'standard' | 'artistic' | 'type';

function Values({ c, over, more }: { c: Colour; over?: boolean; more?: boolean }) {
  const { edit, palette, say, print } = useApp();
  const [errs, setErrs] = useState<Record<string, string | null>>({});
  const rgb = hexToRgb(c.hex), cmyk = cmykOf(c);
  const change = (hex: string, build?: CMYK) => {
    if (palette.some(x => x.id !== c.id && x.hex === hex)) return `${hex} is already in your palette`;
    edit(c.id, { hex, cmyk: build, name: c.named ? c.name : autoName(hex) });
  };
  const err = (k: string) => ({ errorId: `err-${k}-${c.id}`, onError: (m: string | null) => setErrs(e => (e[k] === m ? e : { ...e, [k]: m })) });
  const nums = (v: string) => (v.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  const rows = [
    { k: 'NAME', copy: c.name, el: <Commit label="Colour name" className="w-full bare bg-transparent py-1 text-[15px] font-medium outline-none pointer-coarse:text-base" value={c.name}
      onLive={v => v.trim() && edit(c.id, { name: v, named: true }, 'name' + c.id)}
      onCommit={v => { if (!v.trim()) edit(c.id, { name: autoName(c.hex), named: false }); else if (v !== v.trim()) edit(c.id, { name: v.trim(), named: true }, 'name' + c.id); }} /> },
    { k: 'HEX', copy: c.hex, el: <Commit label="HEX value" {...err('HEX')} size={7} className="num bare bg-transparent py-1 text-base font-bold uppercase outline-none" value={c.hex}
      onCommit={v => { const h = normaliseHex(v); return h ? change(h) : 'Use a 3 or 6 digit HEX value, such as #3B82F6'; }} /> },
    { k: 'RGB', copy: `rgb(${rgb.join(', ')})`, el: <Commit label="RGB values" {...err('RGB')} inputMode="numeric" size={rgb.join(', ').length} className="num bare bg-transparent py-1 text-[14px] outline-none pointer-coarse:text-base" value={rgb.join(', ')}
      onCommit={v => { const n = nums(v); return n.length === 3 && n.every(x => x <= 255) ? change(rgbToHex(n)) : 'Use three numbers from 0 to 255'; }} /> },
    { k: 'CMYK', copy: cmyk.join(', '), el: <Commit label="CMYK values" {...err('CMYK')} inputMode="numeric" size={cmyk.join(', ').length} className="num bare bg-transparent py-1 text-[14px] outline-none pointer-coarse:text-base" value={cmyk.join(', ')}
      onCommit={v => {
        const n = nums(v);
        if (n.length !== 4 || n.some(x => x > 100)) return 'Use four numbers from 0 to 100';
        // A set ink build belongs to print; the screen colour stays as it is.
        edit(c.id, { cmyk: n as CMYK });
        say('Ink build saved. The screen colour is unchanged.');
      }} /> },
  ];
  const [h, s, v] = hsb(c.hex), lab = lab50(c.hex), ok = oklchText(c.hex);
  const still = (t: string) => <span className="num block py-1 text-[14px]">{t}</span>;
  const extra = more ? [
    { k: 'HSB', copy: `${h}, ${s}, ${v}`, el: still(`${h}, ${s}, ${v}`) },
    { k: 'LAB', copy: lab.join(', '), el: still(lab.join(', ')) },
    { k: 'OKLCH', copy: `oklch(${ok})`, el: still(ok) },
  ] : [];
  return (
    <div className="flex flex-col gap-3">
      {[...rows, ...extra].map(r => (
        <div key={r.k}><div className={`value group/v flex max-w-full items-center rounded-xl border border-white/10 py-1 pl-4 pr-1.5 text-white backdrop-blur-md ${r.k === 'NAME' ? '' : 'w-fit'} ${errs[r.k] ? '!border-red-400' : ''} ${over ? 'bg-black/75' : 'bg-well'}`}>
          <span className={`tag shrink-0 ${over ? '!text-[#C9CDD5]' : ''} ${r.k === 'HEX' ? 'w-9' : 'w-15'}`} title={r.k === 'CMYK' ? (c.cmyk ? 'Your own ink build' : print.name) : r.k === 'LAB' ? 'D50, as Adobe apps show it' : undefined}>{r.k}</span>
          <div className={r.k === 'NAME' ? 'flex-1' : ''}>{r.el}</div>
          {r.k === 'CMYK' && c.cmyk && <button className="icon !size-8" title="Set by hand. Go back to the calculated build." aria-label="Go back to the calculated CMYK build" onClick={() => edit(c.id, { cmyk: undefined })}><RotateCcw size={15} /></button>}
          <CopyBtn text={r.copy} what={r.k} className="opacity-0 focus-visible:opacity-100 group-hover/v:opacity-100 pointer-coarse:opacity-100" />
        </div>{errs[r.k] && <p role="alert" id={`err-${r.k}-${c.id}`} className="mt-1 rounded-lg bg-[#121212] px-3 py-1.5 text-[13px] text-red-300">{errs[r.k]}</p>}</div>
      ))}
    </div>
  );
}

const Contrast = ({ hex }: { hex: string }) => (
  <div><h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-dim">WCAG Contrast</h3><div className="grid grid-cols-2 gap-3">
    {(['#FFFFFF', '#000000'] as const).map(bg => {
      const r = contrast(hex, bg);
      return (
        <div key={bg} className="flex flex-col items-start gap-1.5 rounded-xl border border-white/10 bg-well p-3.5 text-[13px]">
          <span className="text-dim">On {bg === '#FFFFFF' ? 'white' : 'black'}</span>
          <span className="num text-lg font-semibold leading-none">{ratioText(r)}</span>
          <Badge compact level={level(r)} label="Normal" /><Badge compact level={level(r, true)} label="Large" /><Badge compact level={uiLevel(r)} label="Icons" />
        </div>
      );
    })}
  </div></div>
);

/** The same hex always draws the same waves. */
const Waves = memo(({ hex }: { hex: string }) => {
  const layers = useMemo(() => {
    let h = 2166136261;
    for (const ch of hex) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 2 ** 32;
    const dark = chroma(hex).luminance() > 0.35;
    return Array.from({ length: 6 }, (_, i) => {
      const y = 45 + i * 62, a = 22 + rnd() * 46, p = rnd() * 6.28, f = 1 + rnd() * 1.6;
      const pts = Array.from({ length: 9 }, (_, j) => [j * 50, y + Math.sin(p + (j / 8) * 6.28 * f) * a]);
      let d = `M0 ${pts[0][1].toFixed(1)}`;
      for (let j = 1; j < pts.length; j++) d += ` C${pts[j - 1][0] + 25} ${pts[j - 1][1].toFixed(1)} ${pts[j][0] - 25} ${pts[j][1].toFixed(1)} ${pts[j][0]} ${pts[j][1].toFixed(1)}`;
      return { d: d + ' V500 H0Z', fill: chroma.mix(hex, dark ? '#000' : i % 2 ? '#fff' : '#000', (i + 1) * (dark ? 0.09 : 0.075), 'oklab').hex() };
    });
  }, [hex]);
  return <svg aria-hidden viewBox="0 0 400 500" preserveAspectRatio="none" className="absolute inset-0 size-full"><rect width="400" height="500" fill={hex} />{layers.map((l, i) => <path key={i} d={l.d} fill={l.fill} />)}</svg>;
});

function TypePreview({ hex }: { hex: string }) {
  const [mode, setMode] = useSticky<'bg' | 'text'>('type-mode-' + hex, 'bg');
  return (
    <div className="flex flex-col gap-3 px-6 pb-6 max-sm:px-4 max-sm:pb-4">
      <Segmented label="Use this colour as" value={mode} onChange={setMode} options={[{ v: 'bg', t: 'Background' }, { v: 'text', t: 'Text' }]} />
      {(['#FFFFFF', '#000000'] as const).map(o => {
        const r = contrast(hex, o);
        return (
          <div key={o} className="rounded-xl border border-white/10 p-4" style={mode === 'bg' ? { background: hex, color: o } : { background: o, color: hex }}>
            <p className="text-2xl font-semibold leading-tight">Quick brown fox</p>
            <p className="mb-3 mt-1 text-sm">Body copy at 14 pixels, {mode === 'bg' ? (o === '#FFFFFF' ? 'white' : 'black') + ' on this colour' : 'set on ' + (o === '#FFFFFF' ? 'white' : 'black')}.</p>
            <div className="flex flex-wrap items-center gap-1.5"><span className="num mr-1 text-sm font-semibold">{ratioText(r)}</span><Badge compact level={level(r)} label="Normal" /><Badge compact level={level(r, true)} label="Large" /></div>
          </div>
        );
      })}
    </div>
  );
}

export function ColourCard({ c, view, more }: { c: Colour; view: View; more: boolean }) {
  const { edit, remove, say, palette } = useApp();
  const phone = useMedia('(max-width: 639px)'), [open, setOpen] = useSticky('open-' + c.id, false), shut = phone && !open;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: c.id });
  const ink = readable(c.hex);
  const quiet = shut ? '' : ' opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100';
  const tool = 'grid size-10 place-items-center rounded-lg transition-colors hover:bg-black/15 pointer-coarse:size-11';
  const drop = () => {
    const i = palette.findIndex(x => x.id === c.id), next = palette[i + 1] ?? palette[i - 1];
    remove(c.id); say(`${c.name} removed. Undo brings it back.`);
    // Keep the keyboard where it was, on the neighbouring card.
    requestAnimationFrame(() => (next ? document.querySelector<HTMLElement>(`#card-${next.id} [data-next]`) : document.getElementById('colour-input'))?.focus());
  };
  const lock = <button className={tool + (c.locked ? '' : quiet)} aria-pressed={!!c.locked} aria-label={`${c.locked ? 'Unlock' : 'Lock'} ${c.name}`} title={c.locked ? 'Locked: Generate will keep it' : 'Lock so Generate keeps it'} onClick={() => edit(c.id, { locked: !c.locked })}>{c.locked ? <Lock size={18} /> : <LockOpen size={18} className="opacity-60" />}</button>;
  const fold = phone && <button className={tool} data-next={shut || undefined} aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} details for ${c.name}`} onClick={() => setOpen(!open)}>{open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}</button>;
  const bar = (
    <div className="relative z-10 flex items-center justify-between p-1.5" style={{ color: ink }}>
      <button ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Move ${c.name}`} title="Drag to reorder, or press Space then the arrow keys"
        className={`${tool} touch-none cursor-grab opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100`}><GripHorizontal size={20} /></button>
      {shut && <span className="flex-1 px-1.5 text-sm leading-tight"><span className="block truncate font-semibold">{c.name}</span><span className="num text-[13px]">{c.hex}</span></span>}
      <span className="flex">
        {lock}{!shut && <button className={tool + quiet} data-next aria-label={`Remove ${c.name}`} title="Remove" onClick={drop}><Trash2 size={18} /></button>}{fold}
      </span>
    </div>
  );
  return (
    <div ref={setNodeRef} id={'card-' + c.id} className={isDragging ? 'relative z-20 opacity-90' : ''} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <motion.article initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.2 }}
        className="group relative h-full overflow-hidden rounded-3xl border border-white/10 bg-panel shadow-[0_12px_32px_rgba(0,0,0,.35)]">
        {shut && <div className="relative py-1" style={{ background: c.hex }}><Edge hex={c.hex} />{bar}</div>}
        {!shut && view === 'artistic' && <><Waves hex={c.hex} />{bar}<div className="relative p-6 pt-44 max-sm:p-4 max-sm:pt-32"><Values c={c} over more={more} /></div></>}
        {!shut && view === 'standard' && <><div className="relative h-40 max-sm:h-28" style={{ background: c.hex }}><Edge hex={c.hex} />{bar}</div><div className="flex flex-col gap-6 p-6 max-sm:p-4"><Values c={c} more={more} /><Contrast hex={c.hex} /></div></>}
        {!shut && view === 'type' && <><div style={{ background: c.hex }}>{bar}<div className="p-6 pt-1 max-sm:p-4 max-sm:pt-1"><Values c={c} over more={more} /></div></div><div className="pt-6 max-sm:pt-4"><TypePreview hex={c.hex} /></div></>}
      </motion.article>
    </div>
  );
}
