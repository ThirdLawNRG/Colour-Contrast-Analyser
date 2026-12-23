import { ReactNode } from 'react';
import { Download, Shuffle } from 'lucide-react';
import { useApp, useSticky } from '../store';
import { Colour, cmykOf, contrast, level, luminance, oklch, ratioText, readable } from '../utils/color';
import { save } from '../utils/files';
import { Badge } from './Badge';
import { Empty, Pick, useMedia } from './ui';

const ROLES = ['Ground', 'Ink', 'Lead', 'Support', 'Accent'] as const;
// Real layouts lean on white and black, so both stand in when a palette has no light or dark colour of its own.
const PAPER: Colour = { id: 'paper', hex: '#FFFFFF', name: 'White (not in palette)' }, BLACK: Colour = { id: 'black', hex: '#141414', name: 'Black (not in palette)' };
function assign(p: Colour[]): Colour[] {
  const pale = p.reduce((a, b) => (luminance(b.hex) > luminance(a.hex) ? b : a)), ground = luminance(pale.hex) > 0.6 ? pale : PAPER;
  const deep = p.reduce((a, b) => (contrast(b.hex, ground.hex) > contrast(a.hex, ground.hex) ? b : a)), ink = contrast(deep.hex, ground.hex) >= 7 ? deep : BLACK;
  const rest = p.filter(c => c !== ground && c !== ink).sort((a, b) => oklch(b.hex)[1] - oklch(a.hex)[1]);
  const r = rest.length ? rest : [ink];
  return [ground, ink, r[0], r[1 % r.length], r[2 % r.length]];
}
export function MockupTab() {
  const { palette, say } = useApp(), phone = useMedia('(max-width: 639px)');
  const [chosen, setChosen] = useSticky<Record<string, string>>('roles', {}), [brand, setBrand] = useSticky('brand', 'Tidewell'), [line, setLine] = useSticky('line', 'Night Market');
  if (!palette.length) return <Empty>Add colours to try them on real layouts.</Empty>;
  const auto = assign(palette), choices = [...palette, PAPER, BLACK], role = ROLES.map((r, i) => choices.find(c => c.id === chosen[r]) ?? auto[i]);
  const [g, k, a, b, c] = role.map(r => r.hex);
  const on = (bg: string) => [k, g, a, b, c].reduce((x, y) => (contrast(y, bg) > contrast(x, bg) + 0.01 ? y : x), k);
  const words = line.trim().split(/\s+/).slice(0, 4), big = Math.min(88, 520 / Math.max(3, ...words.map(w => w.length)));
  const F = { fontFamily: "Inter, Helvetica, Arial, sans-serif" };
  const T = (x: number, y: number, s: number, t: string, fill: string, w = 500, anchor: 'start' | 'middle' | 'end' = 'start') => <text x={x} y={y} fontSize={s} fontWeight={w} fill={fill} textAnchor={anchor} letterSpacing={s > 30 ? -s * 0.045 : 0}>{t}</text>;
  const fit = (max: number, s: number) => Math.min(s, max / Math.max(1, brand.length * 0.6));
  const boards: { name: string; w: number; h: number; art: ReactNode }[] = [
    { name: 'Poster', w: 400, h: 560, art: <>
      <rect width="400" height="560" fill={g} /><rect y="215" width="400" height="345" fill={a} />
      <circle cx="285" cy="215" r="118" fill={b} /><path d="M167 215a118 118 0 0 0 236 0Z" fill={k} />
      {[0, 1, 2, 3, 4].map(i => <path key={i} d={`M${-20 + i * 92} 430a46 46 0 0 1 92 0v130h-92Z`} fill={[k, b, c, k, b][i]} />)}
      {[0, 1, 2, 3, 4].map(i => <circle key={i} cx={26 + i * 92} cy={438} r="17" fill={[c, k, g, b, k][i]} />)}
      {words.map((w, i) => <g key={i}>{T(24, 24 + big * 0.86 + i * big * 0.94, big, w, on(g), 700)}</g>)}
      {T(24, 268, 15, 'Friday 6 to 11 pm', on(a), 600)}{T(24, 290, 15, 'Harbour Lane', on(a))}{T(24, 312, 15, 'Free entry', on(a))}</> },
    { name: 'Business cards', w: 560, h: 784, art: <>
      <rect width="560" height="784" fill={b} /><g transform="translate(0 112) rotate(-8 280 280)">
        <rect x="70" y="72" width="370" height="212" fill="#000" opacity=".18" /><rect x="62" y="62" width="370" height="212" fill={k} />
        <circle cx="342" cy="168" r="58" fill={a} /><path d="M284 168a58 58 0 0 1 116 0Z" fill={c} />{T(88, 240, fit(190, 34), brand, on(k), 700)}
        <rect x="136" y="306" width="370" height="212" fill="#000" opacity=".18" /><rect x="128" y="296" width="370" height="212" fill={g} /><rect x="128" y="296" width="16" height="212" fill={a} />
        {T(172, 350, 25, 'Ines Okafor', on(g), 700)}{T(172, 374, 15, 'Studio director', on(g))}{T(172, 462, 14, 'ines@' + (brand.toLowerCase().replace(/[^a-z0-9]/g, '') || 'studio') + '.example', on(g))}{T(172, 482, 14, '555 0142', on(g))}</g></> },
    { name: 'Packaging', w: 400, h: 560, art: <>
      <rect width="400" height="560" fill={a} /><ellipse cx="208" cy="506" rx="138" ry="16" fill="#000" opacity=".22" />
      <path d="M88 96h224l14 404q-126 18-252 0Z" fill={k} /><path d="M88 96h224l-3-44H91Z" fill={k} /><path d="M91 52h218v13H91Z" fill={c} />
      <path d="M80 330q60-50 120 0t120 0l6 170q-126 18-252 0Z" fill={b} /><path d="M77 392q60-46 122 0t123 0l4 108q-126 18-252 0Z" fill={c} />
      <rect x="122" y="138" width="156" height="156" fill={g} />{T(200, 196, fit(134, 30), brand, on(g), 700, 'middle')}{T(200, 224, 14, 'Slow roasted', on(g), 500, 'middle')}{T(200, 272, 14, '250 g', on(g), 600, 'middle')}
      <path d="M312 96l14 404q-14 3-30 5l-8-409Z" fill="#000" opacity=".16" /></> },
    { name: 'App screen', w: 400, h: 560, art: <>
      <rect width="400" height="560" fill={c} /><rect x="76" y="32" width="248" height="560" rx="38" fill="#111" /><clipPath id="ph"><rect x="84" y="40" width="232" height="560" rx="31" /></clipPath>
      <g clipPath="url(#ph)"><rect x="84" y="40" width="232" height="560" fill={g} /><rect x="84" y="40" width="232" height="212" fill={k} />
        {T(104, 94, fit(150, 20), brand, on(k), 700)}<circle cx="286" cy="88" r="14" fill={a} />{T(104, 140, 14, 'Tonight', on(k))}{T(104, 176, Math.min(28, 340 / Math.max(6, line.length)), line, on(k), 700)}
        <rect x="104" y="196" width="110" height="38" rx="19" fill={a} />{T(159, 220, 14, 'Get tickets', on(a), 600, 'middle')}
        {['Noodle bar', 'Print stall', 'Brass band'].map((t, i) => <g key={t}><rect x="104" y={274 + i * 76} width="58" height="58" rx="12" fill={[b, a, c][i]} /><circle cx="133" cy={303 + i * 76} r="13" fill={on([b, a, c][i])} />{T(178, 298 + i * 76, 16, t, on(g), 600)}{T(178, 320 + i * 76, 14, ['6 pm', '7 pm', '9 pm'][i], on(g))}</g>)}
        <rect x="84" y="504" width="232" height="60" fill={k} />{[0, 1, 2].map(i => <circle key={i} cx={136 + i * 64} cy="532" r="9" fill={i ? on(k) : a} />)}</g></> },
  ];
  // A brand-guide page that puts every colour's own name on show.
  const n = palette.length, cut = (s: string, m: number) => (s.length > m ? s.slice(0, m - 1).trimEnd() + '…' : s), info = (x: Colour) => [x.hex, 'CMYK ' + cmykOf(x).join(' ')];
  const cols = phone ? 1 : n <= 6 ? n : Math.ceil(n / Math.ceil(n / 6)), rows = Math.ceil(n / cols), GW = phone ? 400 : 1000, CH = phone ? 74 : rows > 1 ? 200 : 360, GH = 110 + rows * CH;
  boards.push({ name: 'Colour guide', w: GW, h: GH, art: <><rect width={GW} height={GH} fill={g} />{T(28, 68, fit(GW * 0.55, 40), brand, on(g), 700)}{T(GW - 28, 66, phone ? 15 : 18, 'Colour guide', on(g), 500, 'end')}
    {palette.map((x, i) => {
      const inRow = Math.floor(i / cols) === rows - 1 ? n - (rows - 1) * cols : cols, w = GW / inRow, X = (i % cols) * w, Y = 110 + Math.floor(i / cols) * CH, f = readable(x.hex), size = phone ? 19 : 20, room = Math.max(4, Math.floor((phone ? 230 : w - 30) / (size * 0.6)));
      return <g key={x.id}><rect x={X} y={Y} width={w + 0.5} height={CH + 0.5} fill={x.hex} />{phone ? <>{T(28, Y + 44, size, cut(x.name, room), f, 700)}{T(372, Y + 32, 14, info(x)[0], f, 500, 'end')}{T(372, Y + 52, 14, info(x)[1], f, 500, 'end')}</> : <>{T(X + 18, Y + CH - 62, size, cut(x.name, room), f, 700)}{T(X + 18, Y + CH - 38, 14, info(x)[0], f)}{T(X + 18, Y + CH - 18, 14, info(x)[1], f)}</>}</g>;
    })}</> });
  const grab = async (id: string, name: string) => { const n = document.getElementById(id)!.cloneNode(true) as SVGElement; n.removeAttribute('class'); n.removeAttribute('id'); n.style.removeProperty('aspect-ratio'); n.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); say(await save(name.toLowerCase().replace(/ /g, '-') + '.svg', new XMLSerializer().serializeToString(n))); };
  const r = contrast(k, g);
  return (
    <div className="flex flex-col gap-6">
      <section className="panel flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="h2">Try it on real layouts</h3>
          <button className="btn" onClick={() => { const s = [...palette].sort(() => Math.random() - 0.5), dark = Math.random() < 0.4, [gr, inkC] = auto;
            setChosen({ Ground: dark ? inkC.id : gr.id, Ink: dark ? gr.id : inkC.id, ...Object.fromEntries(ROLES.slice(2).map((x, i) => [x, s[i % s.length].id])) }); }}><Shuffle size={16} />Shuffle roles</button></div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{ROLES.map((x, i) => <Pick key={x} id={'role-' + x} label={x} value={role[i].id} onChange={id => setChosen(s => ({ ...s, [x]: id }))} colours={choices} />)}</div>
        <div className="flex flex-wrap items-end gap-4"><label className="flex flex-1 basis-40 flex-col gap-1.5 text-sm text-dim">Brand name<input id="brand" className="field" maxLength={18} value={brand} onChange={e => setBrand(e.target.value)} /></label><label className="flex flex-1 basis-40 flex-col gap-1.5 text-sm text-dim">Headline<input id="headline" className="field" maxLength={26} value={line} onChange={e => setLine(e.target.value)} /></label>
          <span className="flex min-h-10 items-center gap-2 text-sm">Ink on ground <span className="num font-semibold">{ratioText(r)}</span><Badge level={level(r)} /></span></div>
      </section>
      <div className="grid gap-5 sm:grid-cols-2">{boards.map((x, i) => (
        <figure key={x.name} className={`${i === 4 ? 'sm:col-span-2' : ''} overflow-hidden rounded-3xl border border-white/10 bg-panel`}><svg id={'board' + i} viewBox={`0 0 ${x.w} ${x.h}`} preserveAspectRatio="xMidYMid slice" className="block w-full" role="img" aria-label={`${x.name} mock-up in your palette`} style={{ ...F, aspectRatio: i === 4 ? `${x.w} / ${x.h}` : '5 / 7' }}>{x.art}</svg>
          <figcaption className="flex items-center justify-between py-1.5 pl-4 pr-2 text-sm font-medium">{x.name}<button className="icon" aria-label={`Save ${x.name} as SVG`} title="Save SVG" onClick={() => grab('board' + i, x.name)}><Download size={18} /></button></figcaption></figure>))}</div>
      <p className="sub">Names and details on the mock-ups are placeholders.</p>
    </div>
  );
}
