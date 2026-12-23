import { useContext, useRef } from 'react';
import { TriangleAlert, Upload } from 'lucide-react';
import { PrintCtx, useApp, useSticky } from '../store';
import { cmykOf, inkTotal, luminance, proof, readable, reduceInk } from '../utils/color';
import { EditableName } from './Names';
import { Segmented } from './ui';

const INK = ['#00AEEF', '#EC008C', '#FFF200', '#8C8C8C'];
export function PrintTab() {
  const { palette, edit, say } = useApp(), print = useContext(PrintCtx), [stock, setStock] = useSticky<'300' | '280' | '240'>('stock', '300'), limit = +stock, file = useRef<HTMLInputElement>(null);
  const real = print.name !== 'Plain conversion';
  const rows = palette.map(c => { const k = cmykOf(c); return { c, k, t: inkTotal(k), e: proof(c, print.paper) }; });
  const over = rows.filter(r => r.t > limit).length, dull = rows.filter(r => r.e.verdict === 'Will dull').length, slight = rows.filter(r => r.e.verdict === 'Slight shift').length;
  const issues = [dull && `${dull} ${dull === 1 ? 'colour' : 'colours'} will look duller in print`, slight && `${slight}${dull ? '' : slight === 1 ? ' colour' : ' colours'} may shift slightly`, over && `${over} over the ink limit`].filter(Boolean).join(', ');
  return (
    <div className="flex flex-col gap-6">
      <section className="panel flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h3 className="h2">CMYK conversion</h3><p className="sub">Sets every CMYK value in the app, including exports. Use the profile your printer gives you if they have one.</p></div>
          <button className="btn" onClick={() => file.current!.click()}><Upload size={16} />{print.hasOwn ? 'Replace my profile' : 'Load my profile (.icc)'}</button>
          <input ref={file} type="file" accept=".icc,.icm" className="hidden" aria-label="Printing profile" onChange={async e => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (f) try { const r = await print.load(f); say(r.kept ? `${r.name} is now in use` : `${r.name} is in use until you close the page`); } catch (x) { say(x instanceof Error ? x.message : 'That profile could not be read'); }
          }} />
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Segmented label="CMYK conversion" value={print.mode} onChange={mode => print.change({ mode })} options={[{ v: 'coated', t: 'Coated FOGRA39' }, ...(print.hasOwn ? [{ v: 'own' as const, t: 'My profile' }] : []), { v: 'plain', t: 'Plain maths' }]} />
          {real && <><label className="flex items-center gap-2 text-sm text-dim">Priority<select id="intent" className="field" value={print.intent} onChange={e => print.change({ intent: e.target.value as 'relative' | 'perceptual' })}><option value="relative">Match colours exactly (relative)</option><option value="perceptual">Keep differences (perceptual)</option></select></label>
            <label className="flex min-h-10 items-center gap-2 text-sm"><input id="paper" type="checkbox" className="size-5 accent-white" checked={print.paper} onChange={e => print.change({ paper: e.target.checked })} />Show paper colour</label></>}
        </div>
        {print.mode === 'own' && real && <p className="text-sm">In use: <strong className="font-semibold">{print.name}</strong></p>}
        {print.error && <p role="alert" className="text-sm text-red-300">{print.error}</p>}
      </section>
      <section className="panel flex flex-wrap items-end justify-between gap-4">
        <div><h3 className="h2">{issues || 'This palette should print well'}</h3><p className="sub">Total ink limit for your stock. Your printer’s own figure always wins.</p></div>
        <Segmented label="Paper stock" value={stock} onChange={setStock} options={[{ v: '300', t: 'Coated 300%' }, { v: '280', t: 'Uncoated 280%' }, { v: '240', t: 'Newsprint 240%' }]} />
      </section>
      <div className="grid gap-4 md:grid-cols-2">{rows.map(({ c, k, t, e }) => {
        const mixed = k.filter(v => v >= 10).length, black = luminance(c.hex) < 0.008, kOnly = k[3] === 100 && t === 100;
        return (
          <article key={c.id} className="overflow-hidden rounded-3xl border border-white/10 bg-panel">
            <div className="flex h-28 text-[13px] font-medium"><span className="flex-1 p-3" style={{ background: c.hex, color: readable(c.hex) }}>Screen</span><span className="flex-1 p-3" style={{ background: e.print, color: readable(e.print) }}>{real ? 'Print proof' : 'Print estimate'}</span></div>
            <div className="flex flex-col gap-3 p-4">
              <div className="flex items-baseline justify-between gap-3"><h4 className="flex-1 font-semibold"><EditableName c={c} /></h4><span className="flex shrink-0 items-center gap-1.5 text-sm">{e.verdict !== 'Safe' && <TriangleAlert size={15} aria-hidden />}{e.verdict === 'Safe' ? 'Prints true' : e.verdict}</span></div>
              <div>
                <div className="relative flex h-4 overflow-hidden rounded bg-well" role="img" aria-label={`Total ink ${t} per cent of a ${limit} per cent limit`}>{k.map((v, i) => <span key={i} style={{ width: `${v / 4}%`, background: INK[i] }} />)}<span className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${limit / 4}%` }} /></div>
                <p className="num mt-1.5 flex justify-between text-sm"><span className="text-dim">C {k[0]}  M {k[1]}  Y {k[2]}  K {k[3]}</span><span className={t > limit ? 'font-semibold' : ''}>{t}% ink</span></p>
              </div>
              {t > limit && <div className="flex flex-wrap items-center gap-3 text-sm"><span className="flex-1 basis-40">Too wet for this stock: it may smear or set off.</span><button className="btn" onClick={() => { edit(c.id, { cmyk: reduceInk(k, limit) }); say(`${c.name} brought down to ${limit}%`); }}>Reduce ink</button></div>}
              {black && (kOnly
                ? <div className="flex flex-wrap items-center gap-3 text-sm"><span className="flex-1 basis-40">Right for text. Large solids look grey in black ink alone.</span><button className="btn" onClick={() => { edit(c.id, { cmyk: [60, 40, 40, 100] }); say('Rich black 60 40 40 100 set'); }}>Use rich black</button></div>
                : <div className="flex flex-wrap items-center gap-3 text-sm"><span className="flex-1 basis-40">Good for large solids. Small text prints sharper in black ink alone.</span><button className="btn" onClick={() => { edit(c.id, { cmyk: [0, 0, 0, 100] }); say('Black ink only set'); }}>Use 100 K</button></div>)}
              {mixed >= 3 && !black && <p className="text-sm text-dim">Mixes {mixed} inks, so avoid it for small text and thin lines where plates can misalign.</p>}
              {c.cmyk && <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-dim">Using your own ink build.<button className="underline underline-offset-4 hover:text-white" onClick={() => edit(c.id, { cmyk: undefined })}>Use the converted values</button></p>}
            </div>
          </article>);
      })}</div>
      <p className="sub">{real ? 'The proof runs each ink build through the printing profile. Your screen still limits it, so ask for a printed proof before a critical job.' : 'Without a profile, CMYK values are plain conversions and the print view is only an estimate of coated stock.'}</p>
    </div>
  );
}
