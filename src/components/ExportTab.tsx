import { useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { useApp, useSticky } from '../store';
import { cmykOf, hexToRgb } from '../utils/color';
import { aco, ase, css, gpl, hosted, procreate, save, scss, sheet, sheetPng, tailwind, tokens, tsv } from '../utils/files';
import { EditableName } from './Names';
import { Empty, Segmented } from './ui';

const CODE = { css: { t: 'CSS', f: css, file: 'palette.css' }, scss: { t: 'SCSS', f: scss, file: '_palette.scss' }, tw: { t: 'Tailwind', f: tailwind, file: 'tailwind.config.js' }, json: { t: 'Design tokens', f: tokens, file: 'palette.tokens.json' } };
export function ExportTab() {
  const { palette, copy, say, print } = useApp(), [tab, setTab] = useSticky<keyof typeof CODE>('code', 'css'), [busy, setBusy] = useState(false);
  if (!palette.length) return <Empty>Add colours to export them.</Empty>;
  const code = CODE[tab].f(palette);
  const run = async (name: string, make: () => any) => { setBusy(true); try { say(await save(name, await make())); } catch { say('That file could not be made. Try again.'); } setBusy(false); };
  const files = [
    ['Adobe swatches', '.ase', 'Illustrator, InDesign, Photoshop. RGB and CMYK folders.', () => run('palette.ase', () => ase(palette))],
    ['Photoshop swatches', '.aco', 'Named RGB swatches for the Swatches panel.', () => run('palette.aco', () => aco(palette))],
    ['Procreate palette', '.swatches', palette.length > 30 ? 'Saves in sets of 30, the most Procreate holds.' : 'Opens straight into Procreate on iPad.', async () => { for (const f of procreate(palette)) await run(f.file, () => f.data); }],
    ['Swatch sheet', '.svg', 'Editable vectors for Figma or Illustrator.', () => run('swatch-sheet.svg', () => sheet(palette).svg)],
    ['Swatch sheet', '.png', 'Ready to drop into a deck or an email.', () => run('swatch-sheet.png', () => sheetPng(palette))],
    ['Open-source palette', '.gpl', 'GIMP, Inkscape, Krita and Scribus.', () => run('palette.gpl', () => gpl(palette))],
  ] as const;
  return (
    <div className="flex flex-col gap-6">
      <section className="panel flex flex-col gap-4"><div><h3 className="h2">Files for your design apps</h3>{hosted && <p className="sub">Here, .ase, .aco, .swatches and .gpl files arrive inside a .zip.</p>}</div>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{files.map(([n, ext, d, f]) => (
          <li key={ext}><button disabled={busy} onClick={f} className="flex h-full w-full items-start gap-3 rounded-xl border border-white/10 bg-well p-4 text-left transition-colors hover:border-white/50"><Download size={20} className="mt-0.5 shrink-0" aria-hidden /><span><span className="block font-semibold">{n} {ext}</span><span className="block text-sm text-dim">{d}</span></span></button></li>))}</ul></section>
      <section className="panel flex flex-col gap-4"><h3 className="h2">Code</h3>
        <div className="flex flex-wrap items-center justify-between gap-3"><Segmented label="Code format" value={tab} onChange={setTab} options={Object.entries(CODE).map(([v, x]) => ({ v: v as keyof typeof CODE, t: x.t }))} />
          <div className="flex gap-2"><button className="btn btn-main" onClick={() => copy(code, CODE[tab].t)}><Copy size={16} />Copy</button><button className="btn" onClick={() => run(CODE[tab].file, () => code)}><Download size={16} />Save</button></div></div>
        <pre tabIndex={0} aria-label="Code preview" className="max-h-96 overflow-auto rounded-xl border border-white/10 bg-well p-4 font-mono text-[13px] leading-6">{code}</pre></section>
      <section className="panel flex flex-col gap-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="h2">Data table</h3><p className="sub">Pastes straight into Excel or Google Sheets. CMYK: {print.name}.</p></div><button className="btn btn-main" onClick={() => copy(tsv(palette), 'Data')}><Copy size={16} />Copy data</button></div>
        <div className="overflow-x-auto"><table className="num w-full min-w-[560px] text-left text-sm"><thead className="text-dim"><tr>{['Colour', 'Name', 'HEX', 'RGB', 'CMYK'].map(h => <th key={h} className="border-b border-white/10 py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
          <tbody>{palette.map(c => <tr key={c.id} className="border-b border-white/5"><td className="py-2 pr-4"><span className="block h-8 w-14 rounded-md border border-white/20" style={{ background: c.hex }} /></td><td className="pr-4 font-medium"><EditableName c={c} /></td><td className="pr-4">{c.hex}</td><td className="pr-4">{hexToRgb(c.hex).join(', ')}</td><td>{cmykOf(c).join(', ')}</td></tr>)}</tbody></table></div></section>
    </div>
  );
}
