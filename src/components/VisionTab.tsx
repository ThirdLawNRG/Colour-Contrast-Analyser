import { useApp } from '../store';
import { VISION, clashes, simulate } from '../utils/color';
import { Pic } from './PaletteTab';
import { Empty } from './ui';

export function VisionTab({ pic }: { pic: Pic }) {
  const { palette } = useApp();
  if (!palette.length) return <Empty>Add colours to see how they look with colour blindness.</Empty>;
  const strip = (filter?: string, m?: number[]) => (
    <div className="flex h-28 overflow-hidden rounded-xl" style={{ filter }}>{palette.map(c => <span key={c.id} className="flex-1" style={{ background: c.hex }} title={m ? `${c.name}: ${c.hex} seen as about ${simulate(c.hex, m)}` : `${c.name}: ${c.hex}`} />)}</div>
  );
  return (
    <div className="flex flex-col gap-6">
      <svg aria-hidden width="0" height="0" className="absolute"><defs>{VISION.map(v => (
        <filter key={v.id} id={v.id} colorInterpolationFilters="linearRGB"><feColorMatrix type="matrix" values={[0, 3, 6].map(i => `${v.m[i]} ${v.m[i + 1]} ${v.m[i + 2]} 0 0`).join(' ') + ' 0 0 0 1 0'} /></filter>))}</defs></svg>
      <section className="panel flex flex-col gap-3"><div><h3 className="h2">Typical vision</h3><p className="sub">{pic ? 'Your palette and your open image, unfiltered.' : 'Your palette, unfiltered. Open an image at the top of the page to test a finished design as well.'}</p></div>{strip()}{pic && <img src={pic.url} alt="Your image, unfiltered" className="max-h-72 self-start rounded-lg" />}</section>
      <div className="grid gap-5 md:grid-cols-2">{VISION.map(v => {
        const x = clashes(palette, v.m);
        return (
          <section key={v.id} className="panel flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3"><h4 className="text-lg font-semibold">{v.name}</h4><p className="text-sm text-dim">{v.note}</p></div>
            {strip(`url(#${v.id})`, v.m)}{pic && <img src={pic.url} alt={`Your image as seen with ${v.name.toLowerCase()}`} className="max-h-72 self-start rounded-lg" style={{ filter: `url(#${v.id})` }} />}
            {x.length ? <ul className="flex flex-col gap-1.5 text-sm">{x.slice(0, 4).map(p => (
              <li key={p.a.id + p.b.id} className="flex items-center gap-2.5"><span className="flex shrink-0 overflow-hidden rounded"><span className="size-6" style={{ background: p.a.hex }} /><span className="size-6" style={{ background: p.b.hex }} /></span><span>{p.a.name} and {p.b.name} {p.d < 5 ? 'look almost the same' : 'are hard to tell apart'}</span></li>))}
              {x.length > 4 && <li className="text-dim">and {x.length - 4} more {x.length === 5 ? 'pair' : 'pairs'}</li>}</ul>
              : <p className="text-sm text-dim">{palette.length > 1 ? 'Every colour stays distinct.' : 'Add a second colour to check for clashes.'}</p>}
          </section>);
      })}</div>
      <p className="sub">Where two colours merge, separate them with lightness, a label, a pattern or a keyline.</p>
    </div>
  );
}
