import type { ReactNode } from 'react';
import { Copy, Plus, WandSparkles } from 'lucide-react';
import { useApp, useSticky } from '../store';
import { CMYK, chroma, clamp, cmykExact, hexToInk, hexToRgb, inkToRgb, readable, rgbToHex, autoName } from '../utils/color';
import { AddChip, Commit, Pick, Segmented } from './ui';

export function Mixer({ onGenerate, children }: { onGenerate: (hex: string) => void; children: (hex: string) => ReactNode }) {
  const { palette, add, say } = useApp();
  const [mode, setMode] = useSticky<'rgb' | 'cmyk'>('mix-mode', 'rgb');
  const [rgb, setRgb] = useSticky<number[]>('mix-rgb', [128, 128, 128]);
  const [cmyk, setCmyk] = useSticky<number[]>('mix-cmyk', () => hexToInk(rgbToHex(rgb)).map(Math.round));
  const isRgb = mode === 'rgb', v = isRgb ? rgb : cmyk, max = isRgb ? 255 : 100;
  const toHex = (x: number[]) => rgbToHex(isRgb ? x : inkToRgb(x)), hex = toHex(v);
  const names = isRgb ? ['Red', 'Green', 'Blue'] : ['Cyan', 'Magenta', 'Yellow', 'Black'];
  const put = (i: number, n: number) => (isRgb ? setRgb : setCmyk)(v.map((x, j) => (j === i ? clamp(Math.round(n) || 0, 0, max) : x)));
  const swap = (m: 'rgb' | 'cmyk') => { if (m !== mode) { m === 'cmyk' ? setCmyk(hexToInk(rgbToHex(rgb)).map(Math.round)) : setRgb(inkToRgb(cmyk)); setMode(m); } };
  return (
    <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_220px] sm:gap-8">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3"><h3 className="text-[15px] font-semibold">Colour Mixer</h3><Segmented label="Mixing mode" value={mode} onChange={swap} options={[{ v: 'rgb', t: 'RGB' }, { v: 'cmyk', t: 'CMYK' }]} /></div>
        {names.map((n, i) => (
          <div key={n} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[13px] text-dim"><span id={'ch' + n}><abbr title={n} className="no-underline">{n === 'Black' ? 'K' : n[0]}</abbr></span>
              <Commit label={`${n} ${isRgb ? '0 to 255' : 'per cent'}`} inputMode="numeric" className="num min-h-8 w-16 rounded-md border border-white/10 bg-well px-2 text-center text-[13px] text-white pointer-coarse:min-h-11 pointer-coarse:text-base" value={String(v[i])} onCommit={s => { const x = parseFloat(s); if (!Number.isNaN(x)) put(i, x); }} /></div>
            <input type="range" id={'mix-' + n} aria-label={n} min={0} max={max} value={v[i]} onChange={e => put(i, +e.target.value)} />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-4">
        <div className="relative min-h-40 flex-1 rounded-2xl border border-white/20" style={{ background: hex }}><span className="absolute left-3 top-3 max-w-[85%] text-sm font-medium" style={{ color: readable(hex) }}>{autoName(hex)}</span><span className="num absolute bottom-3 right-3 rounded-lg border border-white/15 bg-black/60 px-2 py-1 text-[13px] text-white">{hex}</span></div>
        <button className="btn btn-main min-h-11" onClick={() => onGenerate(hex)}><WandSparkles size={17} />Generate palette</button>
        <button className="btn min-h-11" onClick={() => say(add([{ hex, cmyk: isRgb ? undefined : (cmyk as CMYK) }]).added ? `${hex} added to your palette` : `${hex} is already in your palette`)}><Plus size={17} />Add this colour</button>
      </div>
      <div className="sm:col-span-2">{children(hex)}</div>
      {palette.length > 0 && <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2"><span className="mr-2 text-[13px] text-dim">Start from</span>{palette.map(c => <button key={c.id} title={c.name} aria-label={`Load ${c.name}`} className="size-7 rounded-full border border-white/20 pointer-coarse:size-10" style={{ background: c.hex }} onClick={() => { setRgb(hexToRgb(c.hex)); setCmyk(cmykExact(c).map(Math.round)); }} />)}</div>}
    </div>
  );
}

export function Blend() {
  const { palette, copy } = useApp();
  const [a, setA] = useSticky('blend-a', ''), [b, setB] = useSticky('blend-b', ''), [n, setN] = useSticky('blend-n', 7), [angle, setAngle] = useSticky('blend-angle', 90), [mode, setMode] = useSticky<'oklch' | 'oklab' | 'rgb'>('blend-mode', 'oklab');
  if (palette.length < 2) return null;
  const x = palette.find(c => c.id === a) ?? palette[1], y = palette.find(c => c.id === b) ?? palette[palette.length > 2 ? 2 : 0];
  const at = (t: number) => chroma.mix(x.hex, y.hex, t, mode).hex().toUpperCase();
  const steps = Array.from({ length: n }, (_, i) => at(i / (n - 1)));
  // Sampled stops, so the gradient looks the same in Figma, Illustrator and older browsers.
  const grad = `linear-gradient(${angle}deg, ${Array.from({ length: 9 }, (_, i) => `${at(i / 8)} ${(i * 12.5).toFixed(1).replace('.0', '')}%`).join(', ')})`;
  return (
    <section className="panel flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="h2">{x.name} to {y.name}</h3><p className="sub">OKLab avoids the grey dip that RGB blends get in the middle. OKLCH travels around the hue wheel.</p></div>
        <Segmented label="Blend method" value={mode} onChange={setMode} options={[{ v: 'oklab', t: 'OKLab' }, { v: 'oklch', t: 'OKLCH' }, { v: 'rgb', t: 'RGB' }]} /></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Pick id="from" label="From" value={x.id} onChange={setA} colours={palette} /><Pick id="to" label="To" value={y.id} onChange={setB} colours={palette} />
        <label className="flex flex-col gap-1.5 text-sm text-dim"><span className="num">{n} steps</span><input id="steps" type="range" min={3} max={12} value={n} onChange={e => setN(+e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm text-dim"><span className="num">Angle {angle}°</span><input id="angle" type="range" min={0} max={360} step={5} value={angle} onChange={e => setAngle(+e.target.value)} /></label>
      </div>
      <div className="overflow-hidden rounded-xl"><div className="h-40" style={{ background: grad }} /><div className="flex flex-wrap">{steps.map((h, i) => <AddChip key={i} hex={h} />)}</div></div>
      <button className="btn self-start" onClick={() => copy(`background: ${grad};`, 'Gradient CSS')}><Copy size={16} />Copy gradient CSS</button>
    </section>
  );
}
