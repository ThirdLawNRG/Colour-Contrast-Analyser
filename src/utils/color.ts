import chroma from 'chroma-js';
import namer from 'color-namer';

export type RGB = [number, number, number];
export type CMYK = [number, number, number, number];
export interface Colour {
  id: string;
  hex: string;
  name: string;
  /** True once the person has typed or imported a name; otherwise the name follows the hex. */
  named?: boolean;
  /** Exact ink build when it differs from the calculated one (brand guide values, imported CMYK). */
  cmyk?: CMYK;
  locked?: boolean;
}
export type Found = { hex: string; name?: string; cmyk?: CMYK; /** Had transparency, which swatches cannot hold. */ clear?: boolean };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------- conversions ---------- */
export const normaliseHex = (s: string): string | null => {
  const m = s.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(m)) return '#' + [...m].map(c => c + c).join('').toUpperCase();
  return /^[0-9a-f]{6}$/i.test(m) ? '#' + m.toUpperCase() : null;
};
export const hexToRgb = (hex: string): RGB => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB;
export const rgbToHex = (rgb: number[]) =>
  '#' + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
/** Unrounded, so rgb → cmyk → rgb always returns the same colour. */
export const rgbToCmykExact = ([r, g, b]: number[]): CMYK => {
  const k = 1 - Math.max(r, g, b) / 255;
  if (k >= 1) return [0, 0, 0, 100];
  return [...[r, g, b].map(v => ((1 - v / 255 - k) / (1 - k)) * 100), k * 100] as CMYK;
};
export const cmykToRgb = ([c, m, y, k]: number[]): RGB =>
  [c, m, y].map(v => Math.round(255 * (1 - v / 100) * (1 - k / 100))) as RGB;
type Inks = { toCmyk(hex: string): CMYK; toRgb(c: number[], paper?: boolean): RGB };
let inks: Inks | null = null;
/** Every CMYK value in the app goes through the active printing profile, or plain maths when there is none. */
export const setInks = (p: Inks | null) => { inks = p; };
export const hexToInk = (hex: string): CMYK => inks?.toCmyk(hex) ?? rgbToCmykExact(hexToRgb(hex));
export const inkToRgb = (c: number[]): RGB => inks?.toRgb(c) ?? cmykToRgb(c);
export const nearBuild = (hex: string, b: CMYK) => hexToInk(hex).every((v, i) => Math.abs(v - b[i]) < 0.6);
export const cmykExact = (c: Colour): CMYK => c.cmyk ?? hexToInk(c.hex);
export const cmykOf = (c: Colour): CMYK => cmykExact(c).map(Math.round) as CMYK;

/* ---------- HSB, and LAB at D50 as Adobe apps show it ---------- */
export const hsb = (hex: string) => { const [h, s, v] = chroma(hex).hsv(); return [Number.isNaN(h) ? 0 : h, s * 100, v * 100].map(Math.round); };
const D50 = [0.96422, 1, 0.82521];
export const lab50 = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map(linear);
  const f = [0.4360747 * r + 0.3850649 * g + 0.1430804 * b, 0.2225045 * r + 0.7168786 * g + 0.0606169 * b, 0.0139322 * r + 0.0971045 * g + 0.7141733 * b]
    .map((v, i) => ((v /= D50[i]) > 216 / 24389 ? Math.cbrt(v) : (841 / 108) * v + 4 / 29));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])].map(v => +v.toFixed(1) + 0);
};
export const labToHex = (l: number, a: number, b: number) => {
  const y = (l + 16) / 116, [X, Y, Z] = [y + a / 500, y, y - b / 200].map((t, i) => D50[i] * (t > 6 / 29 ? t ** 3 : (108 / 841) * (t - 4 / 29)));
  return rgbToHex([3.1338561 * X - 1.6168667 * Y - 0.4906146 * Z, -0.9787684 * X + 1.9161415 * Y + 0.033454 * Z, 0.0719453 * X - 0.2289914 * Y + 1.4052427 * Z]
    .map(v => 255 * ((v = clamp(v, 0, 1)) <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
};
export const oklchText = (hex: string) => { const [l, c, h] = oklch(hex); return `${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${c < 0.002 ? 0 : h.toFixed(1)}`; };

/* ---------- names ---------- */
const nameCache = new Map<string, string>();
export const autoName = (hex: string) => {
  let n = nameCache.get(hex);
  if (!n) nameCache.set(hex, (n = namer(hex, { pick: ['ntc'] }).ntc[0].name));
  return n;
};
export const slug = (s: string) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'colour';
/** Unique slugs, so two colours called "Blue" never overwrite each other in exported code. */
export const slugs = (cs: Colour[]) => {
  const used = new Set<string>();
  return cs.map(c => {
    const base = slug(c.name);
    let s = base, i = 2;
    while (used.has(s)) s = `${base}-${i++}`;
    used.add(s);
    return s;
  });
};
export const make = (f: Found): Colour => ({
  id: uid(), hex: f.hex, name: f.name || autoName(f.hex), named: !!f.name, cmyk: f.cmyk,
});

/* ---------- parsing ---------- */
const N = String.raw`(\d+(?:\.\d+)?)%?`, S = String.raw`[\s,;]+`, G = String.raw`[\s:=]*`, T = String.raw`[\s,;/]*`;
const PATTERN = new RegExp([
  String.raw`#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z])`,
  String.raw`rgba?\(\s*${N}${S}${N}${S}${N}[^)]*\)`,
  String.raw`(?:device-)?cmyk\(\s*${N}${S}${N}${S}${N}${S}${N}\s*\)`,
  String.raw`hsla?\(\s*(\d+(?:\.\d+)?)(?:deg)?${S}${N}${S}${N}[^)]*\)`,
  String.raw`\bR${G}(\d{1,3})${T}G${G}(\d{1,3})${T}B${G}(\d{1,3})\b`,
  String.raw`\bC${G}${N}${T}M${G}${N}${T}Y${G}${N}${T}K${G}${N}`,
  String.raw`(?<![\w#-])([0-9a-f]{6})(?![\w-])`,
  String.raw`(ok)?(lab|lch)\(\s*([\d.]+)(%?)\s*,?\s+(-?[\d.]+)(%?)\s*,?\s+(-?[\d.]+)(?:deg)?(?:\s*/\s*([\d.]+)%?)?\s*\)`,
].join('|'), 'gi');

/** Finds every colour in any text: lists, CSS, SVG, brand-guide copy. */
/** With `words`, plain colour names such as "navy" count too: right for a typed list, wrong for a file of prose. */
export function parseFound(text: string, words = false): Found[] {
  text = text.replace(/https?:\/\/(?:www\.)?coolors\.co\/(?:palette\/|visualizer\/)?((?:[0-9a-f]{6}-)*[0-9a-f]{6})\S*/gi, (_, l: string) => l.split('-').map(x => '#' + x).join(', '));
  text = text.replace(words ? /(^|[,;:\n])([ \t]*)([a-z]{3,20})(?=\s*(?:$|[,;\n}!]))/gi : /(:)([ \t]*)([a-z]{3,20})(?=\s*(?:;|!important))/gi, (all, a: string, b: string, w: string) =>
    /^[0-9a-f]{3,8}$/i.test(w) || /^transparent$/i.test(w) || !chroma.valid(w.toLowerCase()) ? all : a + b + chroma(w.toLowerCase()).hex());
  const out: Found[] = [], seen = new Set<string>();
  for (const m of text.matchAll(PATTERN)) {
    let hex: string | null = null, cmyk: CMYK | undefined;
    const g = m.slice(1), n = (a: number, b: number) => g.slice(a, b).map(Number);
    const rgb = g[1] !== undefined ? n(1, 4) : g[11] !== undefined ? n(11, 14) : null;
    const ink = g[4] !== undefined ? n(4, 8) : g[14] !== undefined ? n(14, 18) : null;
    if (g[0]) hex = normaliseHex(g[0].length > 4 ? g[0].slice(0, 6) : g[0].slice(0, 3));
    else if (rgb) hex = rgb.every(v => v <= 255) ? rgbToHex(rgb) : null;
    else if (ink) { if (ink.every(v => v <= 100)) { cmyk = ink as CMYK; hex = rgbToHex(inkToRgb(ink)); } }
    else if (g[8] !== undefined) hex = chroma.hsl(+g[8] % 360, clamp(+g[9], 0, 100) / 100, clamp(+g[10], 0, 100) / 100).hex().toUpperCase();
    // A bare six-letter word such as "facade" is not a colour; "FACADE" or "3b82f6" is.
    else if (g[18] && (/\d/.test(g[18]) || g[18] === g[18].toUpperCase())) hex = normaliseHex(g[18]);
    else if (g[20]) {
      const L = +g[21], A = +g[23] * (g[24] ? (g[19] ? 0.004 : g[20].toLowerCase() === 'lch' ? 1.5 : 1.25) : 1), B = +g[25], polar = g[20].toLowerCase() === 'lch';
      const x = polar ? A * Math.cos((B * Math.PI) / 180) : A, y = polar ? A * Math.sin((B * Math.PI) / 180) : B;
      if (g[19]) hex = fromOklch(clamp(g[22] ? L / 100 : L, 0, 1), Math.hypot(x, y), ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
      else hex = labToHex(clamp(L, 0, 100), x, y);
    }
    if (!hex || seen.has(hex)) continue;
    const cut = (g[0] && (g[0].length === 8 ? !/ff$/i.test(g[0]) : g[0].length === 4 && !/f$/i.test(g[0]))) || (/^(rgba?|hsla?)\(/i.test(m[0]) && /(,[^,]*,[^,]*,|\/)\s*(0?\.\d+|0|\d{1,2}%)\s*\)$/i.test(m[0])) || (g[26] !== undefined && +g[26] !== 1 && +g[26] !== 100);
    seen.add(hex);
    const before = text.slice(Math.max(0, m.index - 80), m.index).split(/[\n;{},]/).pop()!;
    const cell = before.match(/(?:^|\t)'?([^\t]*[a-z][^\t]*)\t$/i)?.[1];
    const nm = before.match(/(?:--|\$|["']|^\s*)(?:colou?r-)?([a-z][\w -]*?)["']?\s*:\s*["']?$/i)?.[1];
    const generic = nm && /^(color|colour|background|background-color|fill|stroke|border|border-color|hex|rgb|cmyk|value|stop-color)$/i.test(nm);
    out.push({ hex, cmyk, ...(cut && { clear: true }), name: cell ? cell.trim() : nm && !generic ? nm.replace(/[-_]+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase()) : undefined });
  }
  return out;
}
export const parseColors = (text: string) => parseFound(text).map(f => f.hex);

/* ---------- WCAG 2.1 ---------- */
export const linear = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const luminance = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/** Rounded down, so 4.499 never reads as a passing 4.50. */
export const ratioText = (r: number) => (Math.floor(r * 100 + 1e-9) / 100).toFixed(2) + ':1';
export type Level = 'AAA' | 'AA' | 'Pass' | 'Fail';
/** WCAG 1.4.11: icons, buttons, field borders and focus rings need 3:1. */
export const uiLevel = (r: number): Level => (r >= 3 ? 'Pass' : 'Fail');
export const level = (r: number, large = false): Level => (r >= (large ? 4.5 : 7) ? 'AAA' : r >= (large ? 3 : 4.5) ? 'AA' : 'Fail');
export const readable = (hex: string) => (contrast(hex, '#FFFFFF') >= contrast(hex, '#000000') ? '#FFFFFF' : '#000000');

/* ---------- OKLCH helpers ---------- */
export const oklch = (hex: string) => {
  const [l, c, h] = chroma(hex).oklch();
  return [l, c, Number.isNaN(h) ? 0 : h] as RGB;
};
/** Eases chroma down until the colour fits sRGB, which keeps the hue true. */
export const fromOklch = (l: number, c: number, h: number) => {
  let col = chroma.oklch(l, c, h);
  for (let i = 0; i < 80 && c > 0.001 && col.clipped(); i++) col = chroma.oklch(l, (c *= 0.95), h);
  return col.hex().toUpperCase();
};
/** The closest lightness of `hex` that reaches `target` against `against`. */
export function fixContrast(hex: string, against: string, target: number): string | null {
  if (contrast(hex, against) >= target) return hex;
  const [l, c, h] = oklch(hex);
  for (let d = 0.004; d <= 1; d += 0.004)
    for (const x of [l - d, l + d]) {
      if (x < 0 || x > 1) continue;
      const t = fromOklch(x, c, h);
      if (contrast(t, against) >= target) return t;
    }
  return null;
}
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const LIGHT = [0.975, 0.945, 0.89, 0.82, 0.73, 0.645, 0.56, 0.475, 0.395, 0.315, 0.235];
export function scale(hex: string) {
  const [l, c, h] = oklch(hex);
  const base = LIGHT.reduce((b, v, i) => (Math.abs(v - l) < Math.abs(LIGHT[b] - l) ? i : b), 0);
  return STEPS.map((step, i) => {
    const fade = i < base ? 1 - 0.85 * ((LIGHT[i] - l) / Math.max(0.01, 1 - l)) : 1 - 0.5 * ((l - LIGHT[i]) / Math.max(0.01, l));
    return { step, base: i === base, hex: i === base ? hex : fromOklch(LIGHT[i], c * clamp(fade, 0.05, 1), h) };
  });
}

/* ---------- harmonies ---------- */
export function harmonies(hex: string) {
  const [h0, , l] = chroma(hex).hsl();
  const grey = Number.isNaN(h0), h = grey ? 0 : h0;
  const turn = (...d: number[]) => d.map(x => chroma(hex).set('hsl.h', (h + x + 360) % 360).hex().toUpperCase());
  const mono = [-0.3, -0.15, 0.15, 0.3].map(d => clamp(l + d, 0.06, 0.95));
  const all = [
    { name: 'Complementary', note: 'Opposite hue, strongest pull', angles: [0, 180], colours: turn(180) },
    { name: 'Split complementary', note: 'Contrast with less tension', angles: [0, 150, 210], colours: turn(150, 210) },
    { name: 'Analogous', note: 'Neighbours, calm and close', angles: [-30, 0, 30], colours: turn(-30, 30) },
    { name: 'Triadic', note: 'Three even steps, lively', angles: [0, 120, 240], colours: turn(120, 240) },
    { name: 'Tetradic', note: 'Two pairs, needs one leader', angles: [0, 90, 180, 270], colours: turn(90, 180, 270) },
    { name: 'Monochromatic', note: 'One hue, varied lightness', angles: [0], colours: mono.map(x => chroma(hex).set('hsl.l', x).hex().toUpperCase()) },
  ];
  return (grey ? all.slice(-1) : all).map(x => ({ ...x, colours: [...new Set(x.colours)].filter(c => c !== hex) }));
}
export const MOODS = {
  any: { name: 'Anything', l: [0.2, 0.96], c: [0.025, 0.24] }, bright: { name: 'Bright', l: [0.58, 0.86], c: [0.15, 0.27] },
  pastel: { name: 'Pastel', l: [0.85, 0.95], c: [0.035, 0.085] }, muted: { name: 'Muted', l: [0.34, 0.86], c: [0.02, 0.065] },
  dark: { name: 'Dark', l: [0.16, 0.46], c: [0.03, 0.13] }, earthy: { name: 'Earthy', l: [0.3, 0.9], c: [0.03, 0.105] },
} as const;
export type Mood = keyof typeof MOODS;
const pickOne = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
/** Fresh colours that sit well together and with any locked ones, which always stay. */
export function generate(cs: Colour[], mood: Mood = 'any', count = cs.length || 5): Colour[] {
  const list: (Colour | null)[] = [...cs];
  while (list.length > count) { const k = list.findLastIndex(c => !c?.locked); if (k < 0) break; list.splice(k, 1); }
  while (list.length < count) list.push(null);
  const m = MOODS[mood], lead = cs.find(c => c.locked), n = list.length;
  const h = mood === 'earthy' ? 30 + Math.random() * 45 : lead ? oklch(lead.hex)[2] : Math.random() * 360;
  const hues = mood === 'earthy' ? [0, 18, 40, 75, 10] : pickOne([[0, 25, -25, 180], [0, 180, 20, 200], [0, 120, 240, 60], [0, 150, 210, 30], [0, 15, 30, 45]]);
  const off = Math.floor(Math.random() * n), used = new Set(cs.filter(c => c.locked).map(c => c.hex));
  return list.map((c, i) => {
    if (c?.locked) return c;
    const at = n > 1 ? ((i + off) % n) / (n - 1) : 0.6, l = m.l[0] + (m.l[1] - m.l[0]) * at;
    const peak = mood === 'any' ? Math.max(0, 1 - Math.abs(l - 0.62) / 0.55) : 1;
    let hex = '';
    for (let t = 0; t < 30 && (!hex || used.has(hex)); t++)
      hex = fromOklch(clamp(l + (Math.random() - 0.5) * 0.06, 0.12, 0.98), m.c[0] + peak * (0.35 + Math.random() * 0.65) * (m.c[1] - m.c[0]), (h + hues[i % hues.length] + Math.random() * 14 + 353) % 360);
    used.add(hex);
    return { ...make({ hex }), ...(c && { id: c.id }) };
  });
}
export const SCHEMES = {
  complementary: { name: 'Complementary', turns: [180, 0, 180, 0] }, split: { name: 'Split', turns: [150, 210, 0, 150] }, analogous: { name: 'Analogous', turns: [-30, 30, -55, 55] },
  triadic: { name: 'Triadic', turns: [120, 240, 0, 120] }, tetradic: { name: 'Tetradic', turns: [90, 180, 270, 0] }, mono: { name: 'One hue', turns: [0, 0, 0, 0] },
} as const;
export type Scheme = keyof typeof SCHEMES;
/** A usable palette around one exact colour: partners, then a pale and a deep tint for paper and text. */
export function fromBase(hex: string, scheme: Scheme, count: number): string[] {
  const [l, c, h] = oklch(hex), out = [hex], turns = SCHEMES[scheme].turns, soft = Math.min(c, 0.03);
  const add = (L: number, C: number, H: number) => {
    let x = fromOklch(clamp(L, 0.1, 0.98), C, (H + 360) % 360);
    for (let k = 1; k < 50 && out.some(o => chroma.deltaE(o, x) < 4); k++) x = fromOklch(clamp(L + (k % 2 ? 1 : -1) * k * 0.035, 0.1, 0.98), C, (H + 360) % 360);
    if (!out.includes(x)) out.push(x);
  };
  const ends: [number, number][] = [[l > 0.9 ? 0.72 : 0.96, soft * 0.7], [l < 0.3 ? 0.42 : 0.23, Math.min(c, 0.05)]];
  const middle = Math.max(0, count - 1 - (count > 3 ? 2 : count > 2 ? 1 : 0));
  for (let i = 0; i < middle; i++) {
    const step = [0, 0.14, -0.14, 0.24, -0.22, 0.3, -0.28, 0.08, -0.07][scheme === 'mono' ? i + 1 : i] ?? 0;
    const mid = clamp(l, 0.38, 0.82);
    add(mid + (scheme === 'mono' || i > 1 ? step : i ? 0.08 : 0), c * (i > 1 ? 0.8 : 1), h + turns[i % turns.length]);
  }
  for (const [L, C] of ends) if (out.length < count) add(L, C, h);
  return out.slice(0, count);
}
/** Colours of different hues that all just reach `target` on `bg`, so they carry equal weight. Null when none can. */
export function fromContrast(bg: string, target: number, count: number, hue: number): string[] | null {
  const up = contrast(bg, '#FFFFFF') >= contrast(bg, '#000000');
  if (contrast(bg, up ? '#FFFFFF' : '#000000') < target) return null;
  const from = clamp(oklch(bg)[0], 0, 1), out: string[] = [];
  for (let i = 0; i < count; i++) {
    let hit = up ? '#FFFFFF' : '#000000';
    for (let L = from; L >= 0 && L <= 1; L += up ? 0.003 : -0.003) {
      const x = fromOklch(L, 0.17, (hue + (i * 360) / count) % 360);
      if (contrast(x, bg) >= target) { hit = x; break; }
    }
    if (!out.includes(hit)) out.push(hit);
  }
  return out;
}

/* ---------- colour vision (Machado et al. 2009, applied in linear light) ---------- */
export const VISION = [
  { id: 'protanopia', name: 'Protanopia', note: 'Red-blind', m: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998] },
  { id: 'deuteranopia', name: 'Deuteranopia', note: 'Green-blind', m: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881] },
  { id: 'tritanopia', name: 'Tritanopia', note: 'Blue-blind', m: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039] },
  { id: 'achromatopsia', name: 'Achromatopsia', note: 'No colour vision', m: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722] },
];
export const simulate = (hex: string, m: number[]) => {
  const v = hexToRgb(hex).map(linear);
  return rgbToHex([0, 3, 6].map(i => {
    const x = clamp(m[i] * v[0] + m[i + 1] * v[1] + m[i + 2] * v[2], 0, 1);
    return 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
  }));
};
/** Pairs that are clearly different normally but nearly merge once simulated. */
export function clashes(cs: Colour[], m: number[]) {
  const out: { a: Colour; b: Colour; d: number }[] = [], sim = cs.map(c => simulate(c.hex, m));
  for (let i = 0; i < cs.length; i++)
    for (let j = i + 1; j < cs.length; j++) {
      const d = chroma.deltaE(sim[i], sim[j]);
      if (d < 10 && chroma.deltaE(cs[i].hex, cs[j].hex) >= 15) out.push({ a: cs[i], b: cs[j], d });
    }
  return out.sort((x, y) => x.d - y.d);
}

/* ---------- print ---------- */
export const inkTotal = (c: number[]) => c.reduce((a, b) => a + b, 0);
export const reduceInk = ([c, m, y, k]: CMYK, limit: number): CMYK => {
  const f = Math.max(0, (limit - k) / Math.max(1, c + m + y));
  return f >= 1 ? [c, m, y, k] : ([...[c, m, y].map(v => Math.floor(v * f)), k] as CMYK);
};
// Approximate Lab of solid inks and overprints on coated stock (Fogra39-like), with paper and black scaled to 100 and 0.
const SOLIDS = [[100, 0, 0], [0, 0, 0], [55, -37, -50], [48, 74, -3], [89, -5, 93], [47, 68, 48], [50, -68, 33], [24, 22, -46]];
const FACES = (() => {
  const f: { n: number[]; d: number }[] = [], P = SOLIDS;
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) for (let k = j + 1; k < 8; k++) {
    const u = P[j].map((v, a) => v - P[i][a]), w = P[k].map((v, a) => v - P[i][a]);
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const len = Math.hypot(...n); if (len < 1e-6) continue;
    n = n.map(v => v / len);
    let d = n.reduce((s, v, a) => s + v * P[i][a], 0);
    const side = P.map(p => n.reduce((s, v, a) => s + v * p[a], 0) - d);
    if (side.every(s => s <= 1e-6)) f.push({ n, d });
    else if (side.every(s => s >= -1e-6)) f.push({ n: n.map(v => -v), d: (d = -d) });
  }
  return f;
})();
const outside = (lab: number[]) => Math.max(...FACES.map(f => f.n.reduce((s, v, a) => s + v * lab[a], 0) - f.d));
const printCache = new Map<string, { print: string; shift: number; verdict: string }>();
/** The nearest colour the inks can reach. An estimate, not an ICC proof. */
/** How a colour will look in ink: a true proof with a profile, the estimate below without one. */
export function proof(c: Colour, paper: boolean) {
  if (!inks) return printEstimate(c.hex);
  const print = rgbToHex(inks.toRgb(cmykExact(c), paper)), shift = chroma.deltaE(c.hex, rgbToHex(inks.toRgb(cmykExact(c))));
  return { print, shift, verdict: shift < 2.5 ? 'Safe' : shift < 7 ? 'Slight shift' : 'Will dull' };
}
export function printEstimate(hex: string) {
  const hit = printCache.get(hex);
  if (hit) return hit;
  const [l, a, b] = chroma(hex).lab();
  let print = hex;
  if (outside([l, a, b]) > 0.5) {
    let best = Infinity;
    // Lightness is weighted highest: a press keeps a yellow bright and lets its hue drift a little.
    for (let x = Math.max(0, l - 40); x <= Math.min(100, l + 40); x += 1)
      for (let turn = -16; turn <= 16; turn += 4) {
        const r = (turn * Math.PI) / 180, ca = a * Math.cos(r) - b * Math.sin(r), cb = a * Math.sin(r) + b * Math.cos(r);
        for (let t = 1; t >= 0; t -= 0.02) {
          const d = Math.hypot(1.6 * (x - l), ca * t - a, cb * t - b);
          if (d < best && outside([x, ca * t, cb * t]) <= 0.5) { best = d; print = chroma.lab(x, ca * t, cb * t).hex().toUpperCase(); }
        }
      }
  }
  const shift = chroma.deltaE(hex, print);
  const out = { print, shift, verdict: shift < 2.5 ? 'Safe' : shift < 7 ? 'Slight shift' : 'Will dull' };
  printCache.set(hex, out);
  return out;
}
export { chroma, clamp };
