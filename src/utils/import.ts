import { CMYK, Found, RGB, inkToRgb, labToHex, nearBuild, parseFound, rgbToHex, slug, chroma } from './color';
import { readAse } from './files';

const title = (s: string) => s.replace(/[-_.]+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase());
const hsv = (h: number, s: number, v: number) => chroma.hsv(h, s, v).hex().toUpperCase();
const unique = (f: Found[]) => { const seen = new Set<string>(); return f.filter(x => !seen.has(x.hex) && !!seen.add(x.hex)); };

/** GIMP, Inkscape and Krita: "R G B  Name" on each line. */
export const readGpl = (t: string): Found[] => unique([...t.matchAll(/^\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:[ \t]+(.*))?$/gm)]
  .filter(m => [m[1], m[2], m[3]].every(v => +v <= 255))
  .map(m => ({ hex: rgbToHex([+m[1], +m[2], +m[3]]), name: m[4]?.trim() && !/^(untitled|#?[0-9a-f]{6})$/i.test(m[4].trim()) ? m[4].trim() : undefined })));

/** Photoshop swatches. Version 2 carries names and usually follows a nameless version 1 copy. */
export function readAco(buf: ArrayBuffer): Found[] {
  const d = new DataView(buf);
  let p = 0, best: Found[] = [];
  while (p + 4 <= buf.byteLength) {
    const v = d.getUint16(p), n = d.getUint16(p + 2), out: Found[] = [];
    if (v !== 1 && v !== 2) break;
    p += 4;
    for (let i = 0; i < n && p + 10 <= buf.byteLength; i++) {
      const s = d.getUint16(p), w = [2, 4, 6, 8].map(o => d.getUint16(p + o)), sg = (x: number) => (x > 32767 ? x - 65536 : x);
      p += 10;
      let name = '';
      if (v === 2 && p + 4 <= buf.byteLength) {
        const len = d.getUint32(p); p += 4;
        if (p + len * 2 > buf.byteLength) break;
        for (let k = 0; k < len; k++) { const c = d.getUint16(p + k * 2); if (c) name += String.fromCharCode(c); }
        p += len * 2;
      }
      let hex = '', cmyk: CMYK | undefined;
      if (s === 0) hex = rgbToHex(w.slice(0, 3).map(x => x / 257));
      else if (s === 1) hex = hsv((w[0] / 65536) * 360, w[1] / 65535, w[2] / 65535);
      else if (s === 2) { cmyk = w.map(x => +(100 - (x / 65535) * 100).toFixed(2)) as CMYK; hex = rgbToHex(inkToRgb(cmyk)); }
      else if (s === 7) hex = labToHex(w[0] / 100, sg(w[1]) / 100, sg(w[2]) / 100);
      else if (s === 8) hex = rgbToHex(Array(3).fill(255 * (1 - w[0] / 10000)));
      if (hex) out.push({ hex, name: name.trim() || undefined, cmyk });
    }
    if (out.length) best = out;
  }
  if (!best.length) throw new Error('No colours could be read from that .aco file');
  return unique(best);
}

/** Reads one file out of a zip, stored or deflated. */
async function unzip(buf: ArrayBuffer, want: RegExp) {
  const d = new DataView(buf), dec = new TextDecoder();
  let e = buf.byteLength - 22;
  while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return null;
  let p = d.getUint32(e + 16, true);
  for (let i = d.getUint16(e + 10, true); i > 0 && d.getUint32(p, true) === 0x02014b50; i--) {
    const how = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), n = d.getUint16(p + 28, true), skip = d.getUint16(p + 30, true) + d.getUint16(p + 32, true), at = d.getUint32(p + 42, true);
    if (want.test(dec.decode(new Uint8Array(buf, p + 46, n)))) {
      const start = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = new Uint8Array(buf, start, size);
      return how === 0 ? dec.decode(raw) : new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    p += 46 + n + skip;
  }
  return null;
}
export async function readProcreate(buf: ArrayBuffer): Promise<Found[]> {
  const t = await unzip(buf, /Swatches\.json$/i);
  if (!t) throw new Error('That is not a Procreate palette');
  const j = JSON.parse(t), out: Found[] = [];
  for (const p of Array.isArray(j) ? j : [j]) for (const s of p?.swatches ?? [])
    if (s && [s.hue, s.saturation, s.brightness].every(Number.isFinite)) out.push({ hex: hsv(s.hue * 360, s.saturation, s.brightness), name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : undefined });
  return unique(out);
}

/** Design tokens, Tailwind-style nests, and lists of { name, hex }. Names come from the keys. */
export function readJson(t: string): Found[] | null {
  let j: unknown;
  try { j = JSON.parse(t); } catch { return null; }
  const out: Found[] = [];
  const colour = (v: any): Found | null => {
    if (typeof v === 'string') { const f = parseFound(v); return f.length === 1 ? f[0] : null; }
    if (v && typeof v === 'object') {
      if (typeof v.hex === 'string') return colour(v.hex);
      if (v.colorSpace === 'srgb' && Array.isArray(v.components)) return { hex: rgbToHex(v.components.slice(0, 3).map((x: number) => x * 255) as RGB) };
    }
    return null;
  };
  const walk = (n: any, path: string[]) => {
    const f = colour(n?.$value ?? n);
    const own = path.filter(k => !/^(colou?rs?|palette|theme|extend|global|value)$/i.test(k)), key = own.join(' ');
    if (f && (typeof n === 'string' || n.$value || n.hex)) {
      const said = [n.name, n.$description].find(x => typeof x === 'string' && x.trim());
      // A description is only a name if the key was made from it; otherwise it is a usage note.
      out.push({ ...f, name: n.name ? String(n.name) : said && slug(said) === own.at(-1) ? said : key && !/^\d+$/.test(key) ? title(key) : undefined });
    } else if (n && typeof n === 'object') {
      const v = !Array.isArray(n) && (n.color ?? n.colour ?? n.value), c = v && colour(v);
      if (c) out.push({ ...c, name: typeof n.name === 'string' ? n.name : key && !/^\d+$/.test(key) ? title(key) : undefined });
      else for (const [k, x] of Object.entries(n)) if (!k.startsWith('$')) walk(x, [...path, k]);
    }
  };
  walk(j, []);
  return out.length ? unique(out) : null;
}

/** One door for every palette file. */
export async function readPalette(f: File): Promise<Found[]> {
  const ext = f.name.toLowerCase().split('.').pop();
  if (ext === 'ase') return readAse(await f.arrayBuffer()).map(x => ({ ...x, cmyk: x.cmyk && !nearBuild(x.hex, x.cmyk) ? x.cmyk : undefined }));
  if (ext === 'aco') return readAco(await f.arrayBuffer());
  if (ext === 'swatches') return readProcreate(await f.arrayBuffer());
  if (f.size > 5e6) throw new Error('That file is too large to read as text');
  const t = await f.text();
  if (/^\s*GIMP Palette/i.test(t)) return readGpl(t);
  return readJson(t) ?? parseFound(t);
}
