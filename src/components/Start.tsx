import { ReactNode, useMemo, useRef } from 'react';
import { Contrast, FolderOpen, Image as ImageIcon, MonitorUp, Pipette, Plus, Shuffle, SlidersHorizontal, WandSparkles } from 'lucide-react';
import { useApp, useSticky } from '../store';
import { MOODS, Mood, SCHEMES, Scheme, contrast, fromBase, fromContrast, normaliseHex, parseFound, ratioText, readable } from '../utils/color';
import { canCapture, captureScreen } from '../utils/image';
import { Mixer } from './MixTab';
import { ImagePanel, Pic, made } from './PaletteTab';
import { Commit, Edge, Section, Segmented } from './ui';

export type Stream = 'random' | 'image' | 'picker' | 'contrast' | 'sliders';
const STREAMS: { id: Stream; title: string; note: string; Icon: typeof Shuffle }[] = [
  { id: 'random', title: 'Random Palette', note: 'Pick a mood and roll', Icon: Shuffle },
  { id: 'image', title: 'from Image', note: 'Pull colours from a picture', Icon: ImageIcon },
  { id: 'picker', title: 'from Colour Picker', note: 'Build around one colour', Icon: Pipette },
  { id: 'contrast', title: 'from Colour Contrast', note: 'Every colour is readable', Icon: Contrast },
  { id: 'sliders', title: 'from Sliders', note: 'Mix it in RGB or CMYK', Icon: SlidersHorizontal },
];

const Count = ({ value, onChange, min = 2 }: { value: number; onChange: (n: number) => void; min?: number }) => (
  <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-sm text-dim"><span>{value} colours</span><input id="count" type="range" min={min} max={10} value={value} onChange={e => onChange(+e.target.value)} /></label>
);
const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="flex flex-col gap-2"><span className="text-sm text-dim">{label}</span>{children}</div>;
function Preview({ colours, bg }: { colours: string[]; bg?: string }) {
  return (
    <div role="img" aria-label={`Preview: ${colours.join(', ')}`} className="flex min-h-28 overflow-hidden rounded-2xl border border-white/15" style={{ background: bg }}>
      {colours.map(h => bg
        ? <span key={h} className="flex flex-1 flex-col items-center justify-center gap-1 px-1 text-center" style={{ color: h }}><span className="text-3xl font-semibold leading-none sm:text-4xl">Aa</span><span className="num text-xs max-sm:hidden">{ratioText(contrast(h, bg))}</span></span>
        : <span key={h} className="relative flex flex-1 items-end justify-center pb-2.5" style={{ background: h, color: readable(h) }}><Edge hex={h} /><span className="num text-xs max-sm:hidden">{h.slice(1)}</span></span>)}
    </div>
  );
}
/** A colour well: the system picker behind a large swatch, with a HEX field. */
function Well({ id, label, value, onChange, onError, extra }: { id: string; label: string; value: string; onChange: (h: string) => void; onError: (m: string) => void; extra?: ReactNode }) {
  return (
    <Row label={label}>
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="relative size-16 shrink-0 overflow-hidden rounded-2xl border border-white/25 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white" style={{ background: value }}>
          <input id={id} type="color" aria-label={`${label}, open the colour picker`} value={value.toLowerCase()} onChange={e => onChange(e.target.value.toUpperCase())} className="absolute inset-0 size-full cursor-pointer opacity-0" /></span>
        <Commit label={`${label} HEX value`} value={value} className="field num w-32 uppercase" onCommit={v => { const h = normaliseHex(v) ?? parseFound(v, true)[0]?.hex; if (h) onChange(h); else onError('Use a HEX value such as #3B82F6, or a name such as navy'); }} />
        {extra}
      </div>
    </Row>
  );
}

export function Start({ stream, setStream, pic, setPic, openImage, children }: { children: ReactNode; stream: Stream; setStream: (s: Stream) => void; pic: Pic; setPic: (p: Pic) => void; openImage: (f: File, pickOnly?: boolean) => void }) {
  const { palette, add, fill, say, spin } = useApp();
  const [mood, setMood] = useSticky<Mood>('mood', 'any'), [count, setCount] = useSticky('count', 5);
  const [base, setBase] = useSticky('base-hex', '#3B82F6'), [scheme, setScheme] = useSticky<Scheme>('scheme', 'complementary');
  const [ground, setGround] = useSticky('ground', '#FFFFFF'), [target, setTarget] = useSticky<'4.5' | '7' | '3'>('target', '4.5'), [hue, setHue] = useSticky('hue', 255);
  const file = useRef<HTMLInputElement>(null);
  const around = useMemo(() => fromBase(base, scheme, count), [base, scheme, count]);
  const clear = useMemo(() => fromContrast(ground, +target, Math.max(1, count - 1), hue), [ground, target, count, hue]);
  const use = (hexes: string[], from: string) => say(made(fill(hexes.map(hex => ({ hex }))), from));
  const capture = async () => {
    try { openImage(new File([await captureScreen()], 'screen.png', { type: 'image/png' }), true); }
    catch (e: any) { say(e?.name === 'NotAllowedError' ? 'Screen capture was cancelled or blocked. You can paste a screenshot instead.' : 'Screen capture did not work here. Paste a screenshot instead.'); }
  };
  const pipette = async () => {
    try { const { sRGBHex } = await new window.EyeDropper!().open(), hex = normaliseHex(sRGBHex) ?? parseFound(sRGBHex)[0]?.hex; if (hex) setBase(hex); }
    catch (e: any) { if (e?.name !== 'AbortError') say(canCapture() ? 'The pipette is blocked here. Use Capture screen instead.' : 'The pipette is blocked here. Paste a screenshot instead.'); }
  };
  const schemes = <Row label="Harmony"><Segmented label="Harmony" value={scheme} onChange={setScheme} options={Object.entries(SCHEMES).map(([v, s]) => ({ v: v as Scheme, t: s.name }))} /></Row>;
  const go = (onClick: () => void, off = false, text = 'Generate palette') => <button className="btn btn-main min-h-12 px-6 text-[15px]" disabled={off} onClick={onClick}><WandSparkles size={18} />{text}</button>;
  const locked = palette.filter(c => c.locked).length;
  return (
    <Section id="Start" title="How do you want to start?" n={1}>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-5 md:gap-4" role="group" aria-label="Ways to generate a palette">{STREAMS.map(({ id, title, note, Icon }) => {
        const on = id === stream;
        return (
          <button key={id} id={'start-' + id} aria-pressed={on} aria-controls="start-panel" onClick={() => setStream(id)}
            className={`relative flex flex-col items-start gap-4 rounded-3xl border p-4 text-left transition-colors last:max-md:col-span-2 max-md:gap-2.5 ${on ? 'border-white bg-white text-[#121212]' : 'border-white/15 bg-panel text-white hover:border-white/50 hover:bg-[#282828]'}`}>
            <span className={`grid size-11 place-items-center rounded-2xl ${on ? 'bg-[#121212] text-white' : 'bg-white/10'}`}><Icon size={22} aria-hidden /></span>
            <span><span className={`block text-[13px] ${on ? 'text-[#4B5160]' : 'text-dim'}`}>Generate</span><span className="block text-[17px] font-semibold leading-tight tracking-tight">{title}</span><span className={`mt-1.5 block text-[13px] leading-snug max-md:hidden ${on ? 'text-[#4B5160]' : 'text-dim'}`}>{note}</span></span>
          </button>);
      })}</div>
      <div id="start-panel" role="region" aria-labelledby={'start-' + stream} className="panel mt-2.5 sm:!p-7 md:mt-4">
        {stream === 'random' && <div className="flex flex-col gap-6">
          <Row label="Mood"><Segmented label="Mood" value={mood} onChange={setMood} options={Object.entries(MOODS).map(([v, m]) => ({ v: v as Mood, t: m.name }))} /></Row>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-5"><Count value={count} onChange={setCount} />{go(spin)}</div>
          <p className="text-sm text-dim">{locked ? `${locked} locked ${locked === 1 ? 'colour stays' : 'colours stay'} and the rest will suit ${locked === 1 ? 'it' : 'them'}.` : 'Like one? Lock it below, then generate again to find colours that suit it.'}</p>
        </div>}
        {stream === 'image' && <>
          <input ref={file} id="image-file" type="file" accept="image/*" className="hidden" aria-label="Image" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) openImage(f); }} />
          {pic ? <><ImagePanel pic={pic} close={() => setPic(null)} /><button className="btn mt-4" onClick={() => file.current!.click()}><FolderOpen size={17} />Choose another image</button></>
            : <button onClick={() => file.current!.click()} className="flex min-h-52 w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-white/30 p-6 text-center transition-colors hover:border-white/70 hover:bg-white/5"><ImageIcon size={34} aria-hidden /><span className="text-lg font-semibold">Choose an image</span><span className="text-sm text-dim">or drop one anywhere on the page, or paste a screenshot</span></button>}</>}
        {stream === 'picker' && <div className="flex flex-col gap-6">
          <Well id="pick-base" label="Your colour" value={base} onChange={setBase} onError={say} extra={<>
            {window.EyeDropper && <button className="btn" onClick={pipette}><Pipette size={17} />Pick from screen</button>}
            {canCapture() && <button className="btn max-sm:hidden" onClick={capture}><MonitorUp size={17} />Capture screen</button>}</>} />
          {schemes}<Preview colours={around} />
          <div className="flex flex-wrap items-end gap-x-4 gap-y-5"><Count value={count} onChange={setCount} />{go(() => use(around, base))}<button className="btn min-h-12" onClick={() => say(add([{ hex: base }]).added ? `${base} added to your palette` : `${base} is already in your palette`)}><Plus size={17} />Add only this colour</button></div>
        </div>}
        {stream === 'contrast' && <div className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-x-10 gap-y-5">
            <Well id="pick-ground" label="Background" value={ground} onChange={setGround} onError={say} extra={<>{['#FFFFFF', '#121212'].map(h => <button key={h} className="btn" onClick={() => setGround(h)}>{h === '#FFFFFF' ? 'White' : 'Black'}</button>)}</>} />
            <Row label="Every colour must work for"><Segmented label="Contrast target" value={target} onChange={setTarget} options={[{ v: '4.5', t: 'Body text 4.5:1' }, { v: '7', t: 'AAA text 7:1' }, { v: '3', t: 'Icons, large text 3:1' }]} /></Row>
          </div>
          {clear ? <Preview colours={clear} bg={ground} /> : <p role="alert" className="rounded-2xl border border-red-400/60 p-4 text-sm text-red-300">Nothing reaches {target}:1 on {ground}, not even black or white. Choose a lighter or darker background, or a lower target.</p>}
          <div className="flex flex-wrap items-end gap-x-4 gap-y-5"><Count value={count} onChange={setCount} /><button className="btn min-h-12" onClick={() => setHue(h => (h + 47 + Math.random() * 60) % 360)}><Shuffle size={17} />Try other hues</button>{go(() => clear && use([ground, ...clear], `${target}:1 contrast`), !clear)}</div>
          <p className="text-sm text-dim">The background is included as your first colour.{locked ? ' Locked colours stay too, and may not meet the target.' : ''}</p>
        </div>}
        {stream === 'sliders' && <Mixer onGenerate={hex => use(fromBase(hex, scheme, count), hex)}>{hex => <div className="flex flex-col gap-6">{schemes}<Preview colours={fromBase(hex, scheme, count)} /><Count value={count} onChange={setCount} /></div>}</Mixer>}
      </div>
      {children}
    </Section>
  );
}
