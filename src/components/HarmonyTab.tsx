import { Copy, Plus } from 'lucide-react';
import { useApp, useSticky } from '../store';
import { Colour, chroma, harmonies, scale, slug } from '../utils/color';
import { AddChip, Empty, Pick } from './ui';

const Wheel = ({ hex, angles }: { hex: string; angles: number[] }) => {
  const h = chroma(hex).get('hsl.h') || 0, pt = (a: number, r: number) => [32 + r * Math.sin(((h + a) * Math.PI) / 180), 32 - r * Math.cos(((h + a) * Math.PI) / 180)];
  return (
    <span aria-hidden className="relative block size-16 shrink-0 rounded-full" style={{ background: 'conic-gradient(red,#ff0,lime,cyan,blue,#f0f,red)' }}>
      <span className="absolute inset-[7px] rounded-full bg-panel" />
      <svg viewBox="0 0 64 64" className="absolute inset-0">{angles.length > 1 && <polygon points={angles.map(a => pt(a, 28).join()).join(' ')} fill="none" stroke="#fff" strokeOpacity=".6" />}{angles.map(a => <circle key={a} cx={pt(a, 28)[0]} cy={pt(a, 28)[1]} r={a ? 4 : 5.5} fill="#fff" stroke="#121212" strokeWidth="1.5" />)}</svg>
    </span>
  );
};
export function Harmonies({ c }: { c: Colour }) {
  const { add, say } = useApp();
  return (
    <section className="panel flex flex-col gap-6">
      <div><h3 className="h2">Harmonies for {c.name}</h3><p className="sub">Select a swatch to add it to your palette.</p></div>
      <div className="grid gap-x-6 gap-y-7 md:grid-cols-2">{harmonies(c.hex).map(h => (
        <div key={h.name} className="flex flex-col gap-3">
          <div className="flex items-center gap-3"><Wheel hex={c.hex} angles={h.angles} /><div className="flex-1"><h4 className="font-semibold">{h.name}</h4><p className="text-[13px] text-dim">{h.note}</p></div>
            <button className="icon" aria-label={`Add all ${h.name} colours`} title="Add all" onClick={() => { const r = add(h.colours.map(hex => ({ hex }))); say(r.added ? `${r.added} colours added` : 'Already in your palette'); }}><Plus size={20} /></button></div>
          <div className="flex flex-wrap overflow-hidden rounded-xl"><span className="min-h-20 w-8 shrink-0" style={{ background: c.hex }} title={c.name} />{h.colours.map(x => <AddChip key={x} hex={x} />)}</div>
        </div>))}
      </div>
    </section>
  );
}
export function HarmonyTab() {
  const { palette, add, say, copy } = useApp(), [id, setId] = useSticky('base', '');
  if (!palette.length) return <Empty>Add a colour to see what goes with it.</Empty>;
  const c = palette.find(x => x.id === id) ?? palette.reduce((a, b) => (chroma(b.hex).oklch()[1] > chroma(a.hex).oklch()[1] ? b : a)), s = scale(c.hex), n = slug(c.name);
  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-sm"><Pick id="base" label="Base colour" value={c.id} onChange={setId} colours={palette} /></div>
      <section className="panel flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="h2">Tints and shades</h3><p className="sub">Even lightness steps with the hue held steady. Your exact colour sits at {s.find(x => x.base)!.step}.</p></div>
          <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => copy(`'${n}': {\n${s.map(x => `  ${x.step}: '${x.hex}',`).join('\n')}\n},`, 'Tailwind scale')}><Copy size={16} />Tailwind</button><button className="btn" onClick={() => copy(s.map(x => `--color-${n}-${x.step}: ${x.hex};`).join('\n'), 'CSS scale')}><Copy size={16} />CSS</button>
            <button className="btn" onClick={() => { const r = add(s.map(x => ({ hex: x.hex, name: `${c.name} ${x.step}` }))); say(`${r.added} shades added`); }}><Plus size={16} />Add all</button></div></div>
        <div className="flex flex-wrap overflow-hidden rounded-xl">{s.map(x => <AddChip key={x.step} hex={x.hex} note={String(x.step)} tall />)}</div>
      </section>
      <Harmonies c={c} />
    </div>
  );
}
