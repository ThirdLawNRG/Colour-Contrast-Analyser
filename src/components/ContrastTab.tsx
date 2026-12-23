import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bell, Search } from 'lucide-react';
import { useApp, useSticky } from '../store';
import { Colour, autoName, contrast, fixContrast, level, ratioText, uiLevel } from '../utils/color';
import { Badge } from './Badge';
import { Empty, Menu, Pick, Segmented } from './ui';
import { EditableName } from './Names';
import { copyRich, save } from '../utils/files';
import { gridHtml, gridSvg, gridText, listHtml, listText, pairs } from '../utils/matrix';

function Inspector({ fg, bg, setFg, setBg }: { fg: Colour; bg: Colour; setFg: (i: string) => void; setBg: (i: string) => void }) {
  const { palette, edit, add, say } = useApp();
  const [aim, setAim] = useSticky<'body' | 'large' | 'ui'>('aim', 'body'), r = contrast(fg.hex, bg.hex), aa = aim === 'body' ? 4.5 : 3, aaa = aim === 'body' ? 7 : aim === 'large' ? 4.5 : 3, ui = aim === 'ui';
  const fixes = (ui ? [[3, '3:1']] : [[aa, 'AA'], [aaa, 'AAA']]).filter(([t]) => r < +t).flatMap(([t, n]) => [
    { c: fg, what: ui ? 'icon' : 'text', hex: fixContrast(fg.hex, bg.hex, +t), n }, { c: bg, what: 'background', hex: fixContrast(bg.hex, fg.hex, +t), n },
  ]).filter(f => f.hex);
  return (
    <section className="grid overflow-hidden rounded-3xl border border-white/10 bg-panel lg:grid-cols-2">
      <div className="flex min-h-72 flex-col justify-center gap-3 p-6 sm:p-10" style={{ background: bg.hex, color: fg.hex }}>
        <p className="text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">Set in {fg.name}</p>
        <p className="max-w-[45ch] text-base">Body copy on {bg.name}. If this paragraph is a strain to read here, it will be worse on a phone in the sun.</p>
        <p className="text-[13px]">Caption, 13 pixels</p>
        <div aria-hidden className="mt-2 flex flex-wrap items-center gap-3 text-sm font-medium"><span className="rounded-lg px-4 py-2" style={{ background: fg.hex, color: bg.hex }}>Button</span><span className="rounded-lg border-2 px-4 py-1.5" style={{ borderColor: fg.hex }}>Outline</span><Search size={22} /><Bell size={22} /><span className="size-5 rounded border-2" style={{ borderColor: fg.hex }} /></div>
      </div>
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2"><Pick id="fg" label="Text" value={fg.id} onChange={setFg} colours={palette} /><Pick id="bg" label="Background" value={bg.id} onChange={setBg} colours={palette} /></div>
        <div className="flex flex-wrap items-center gap-3"><span className="num text-4xl font-semibold tracking-tight">{ratioText(r)}</span><Badge level={level(r)} label="Normal" /><Badge level={level(r, true)} label="Large" /><Badge level={uiLevel(r)} label="Icons, buttons" /></div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-dim">Fix for<Segmented label="Fix for" value={aim} onChange={setAim} options={[{ v: 'body', t: 'Body text' }, { v: 'large', t: 'Large text' }, { v: 'ui', t: 'Icons, buttons' }]} /></div>
        {fg.id === bg.id ? <p className="sub">Choose two different colours to compare.</p> : fixes.length ? (
          <ul className="flex flex-col gap-2">{fixes.map(f => {
            const taken = palette.some(c => c.hex === f.hex);
            return (
            <li key={f.what + f.n} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-well p-2.5 text-sm">
              <span className="flex items-center gap-1.5"><span className="size-8 rounded-md border border-white/20" style={{ background: f.c.hex }} /><ArrowRight size={15} aria-hidden /><span className="size-8 rounded-md border border-white/20" style={{ background: f.hex! }} /></span>
              <span className="flex-1 basis-32">Change {f.what} to <span className="num font-semibold">{f.hex}</span> for {f.n}</span>
              <span className="flex gap-1.5">
                <button className="btn" disabled={taken} onClick={() => { edit(f.c.id, { hex: f.hex!, cmyk: undefined, name: f.c.named ? f.c.name : autoName(f.hex!) }); say(`${f.c.name} is now ${f.hex}`); }}>Apply</button>
                <button className="btn" disabled={taken} onClick={() => { add([{ hex: f.hex!, name: `${f.c.name} ${f.n}` }]); say(`${f.hex} added as an extra shade`); }}>Add as shade</button>
              </span>
            </li>);
          })}</ul>
        ) : <p className="sub">{r < aaa ? 'No shade of either colour reaches the target. Try another pairing.' : ui ? 'This pair passes for icons, buttons, borders and focus rings. Nothing to fix.' : `This pair passes AAA for ${aim === 'large' ? 'large' : 'all'} text. Nothing to fix.`}</p>}
      </div>
    </section>
  );
}

export function ContrastTab() {
  const { palette: p, say, copy } = useApp();
  const take = async (k: string) => {
    if (k === 'svg') return say(await save('contrast-matrix.svg', gridSvg(p)));
    if (k === 'text') return copy(gridText(p), 'Plain table');
    if (k === 'pass' && !pairs(p, true).length) return say('No pairings pass AA yet, so there is nothing to copy');
    const ok = k === 'grid' ? await copyRich(gridHtml(p), gridText(p)) : await copyRich(listHtml(p, k === 'pass'), listText(p, k === 'pass'));
    say(ok ? 'Table copied with samples. Paste it into your document or spreadsheet.' : 'Copying is blocked here. Try Save as SVG instead.');
  };
  const [a, setA] = useSticky('fg', ''), [b, setB] = useSticky('bg', ''), [only, setOnly] = useSticky('only', false);
  const top = useRef<HTMLDivElement>(null), [away, setAway] = useState(false), enough = p.length > 1;
  useEffect(() => {
    if (!top.current) return;
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: '-64px 0px 0px' });
    io.observe(top.current);
    return () => io.disconnect();
  }, [enough]);
  if (p.length < 2) return <Empty>{p.length ? 'Add one more colour to compare the pairing.' : 'Add at least two colours to compare every pairing.'}</Empty>;
  const bg = p.find(c => c.id === b) ?? p[0];
  // Opens on the pair closest to passing, since that is the one worth fixing.
  const near = p.filter(c => c !== bg).sort((x, y) => Math.abs(contrast(x.hex, bg.hex) - 4.4) - Math.abs(contrast(y.hex, bg.hex) - 4.4))[0];
  const fg = p.find(c => c.id === a) ?? near;
  let pass = 0, ui = 0; const total = (p.length * (p.length - 1)) / 2;
  p.forEach((x, i) => p.slice(i + 1).forEach(y => { const r = contrast(x.hex, y.hex); if (r >= 4.5) pass++; if (r >= 3) ui++; }));
  return (
    <div className="flex flex-col gap-6">
      <div ref={top}><Inspector fg={fg} bg={bg} setFg={setA} setBg={setB} /></div>
      <section className="panel flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h3 className="h2">{pass} of {total} pairings work for body text, {ui} for icons and buttons</h3><p className="sub">Rows are backgrounds, columns are text. Select a cell to test and fix it.</p></div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2"><label className="flex min-h-10 items-center gap-2 text-sm"><input id="only" type="checkbox" className="size-5 accent-white" checked={only} onChange={e => setOnly(e.target.checked)} />Dim pairings that fail AA</label>
            <Menu label="Copy table" onPick={take} items={[['grid', 'Grid with samples'], ['list', 'List with samples'], ['pass', 'List, AA passes only'], ['text', 'Plain text grid'], ['svg', 'Save as SVG picture']]} /></div>
        </div>
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-1.5 text-left">
            <thead><tr><th className="sr-only">Background</th>{p.map(c => <th key={c.id} scope="col" className="min-w-28 align-bottom text-[13px] font-medium"><span className="mb-1.5 block h-3 rounded" style={{ background: c.hex }} /><EditableName c={c} /></th>)}</tr></thead>
            <tbody>{p.map(row => (
              <tr key={row.id}>
                <th scope="row" className="min-w-36 pr-2 text-[13px] font-medium"><span className="flex items-center gap-2"><span className="h-10 w-3 shrink-0 rounded" style={{ background: row.hex }} /><EditableName c={row} /></span></th>
                {p.map(col => {
                  if (row === col) return <td key={col.id} className="rounded-xl bg-well text-center text-[#6b6b6b]" aria-label="Same colour">–</td>;
                  const r = contrast(row.hex, col.hex), on = row === bg && col === fg;
                  return (
                    <td key={col.id} className={only && r < 4.5 ? 'opacity-25' : ''}>
                      <button aria-pressed={on} aria-label={`${col.name} text on ${row.name}, ${ratioText(r)}`} onClick={() => { setA(col.id); setB(row.id); }}
                        className={`flex w-full flex-col gap-1.5 rounded-xl border bg-well p-1.5 text-left hover:border-white/50 ${on ? 'border-white' : 'border-white/10'}`}>
                        <span className="flex h-9 w-full overflow-hidden rounded-md text-sm font-semibold"><span className="grid flex-1 place-items-center" style={{ background: row.hex, color: col.hex }}>Aa</span><span className="flex-1" style={{ background: col.hex }} /></span>
                        <span className="num text-sm font-semibold">{ratioText(r)}</span>
                        <span className="flex flex-col items-start gap-1"><Badge compact level={level(r)} label="Normal" /><Badge compact level={level(r, true)} label="Large" /><Badge compact level={uiLevel(r)} label="Icons" /></span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      {away && <div role="status" className="sticky bottom-3 z-20 mx-auto flex w-full max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-white/25 bg-raise p-2.5 shadow-2xl">
        <span className="grid h-11 w-16 place-items-center rounded-lg border border-white/20 text-lg font-semibold" style={{ background: bg.hex, color: fg.hex }}>Aa</span>
        <span className="flex-1 basis-36 text-sm leading-tight"><span className="num block text-lg font-semibold">{ratioText(contrast(fg.hex, bg.hex))}</span>{fg.name} on {bg.name}</span>
        <Badge level={level(contrast(fg.hex, bg.hex))} label="Normal" />
        <button className="btn btn-main" onClick={() => { top.current!.scrollIntoView({ block: 'start' }); document.getElementById('fg')?.focus({ preventScroll: true }); }}>{contrast(fg.hex, bg.hex) < 7 ? 'See fixes' : 'See detail'}</button>
      </div>}
    </div>
  );
}
