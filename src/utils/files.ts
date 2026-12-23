import { CMYK, Colour, Found, chroma, cmykExact, cmykOf, hexToRgb, readable, rgbToHex, inkToRgb, labToHex, slugs, slug } from './color';

/* ---------- code ---------- */
export const css = (cs: Colour[]) => `:root {\n${slugs(cs).map((s, i) => `  --color-${s}: ${cs[i].hex};`).join('\n')}\n}`;
export const scss = (cs: Colour[]) => slugs(cs).map((s, i) => `$color-${s}: ${cs[i].hex};`).join('\n');
export const tailwind = (cs: Colour[]) =>
  `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n${slugs(cs).map((s, i) => `        '${s}': '${cs[i].hex}',`).join('\n')}\n      },\n    },\n  },\n};`;
export const tokens = (cs: Colour[]) =>
  JSON.stringify({ colour: Object.fromEntries(slugs(cs).map((s, i) => [s, {
    $type: 'color',
    $value: { colorSpace: 'srgb', components: hexToRgb(cs[i].hex).map(v => +(v / 255).toFixed(4)), alpha: 1, hex: cs[i].hex.toLowerCase() },
    $description: cs[i].name,
  }])) }, null, 2);
export const gpl = (cs: Colour[]) =>
  `GIMP Palette\nName: Palette\nColumns: ${Math.min(8, cs.length)}\n#\n${cs.map(c => hexToRgb(c.hex).map(v => String(v).padStart(3)).join(' ') + '\t' + clean(c.name)).join('\n')}\n`;
const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ');
/** A leading = + - @ would run as a formula in a spreadsheet. */
export const sheetSafe = (s: string) => (/^[=+\-@]/.test(clean(s)) ? "'" : '') + clean(s);
export const tsv = (cs: Colour[]) =>
  ['Name\tHEX\tRGB\tCMYK', ...cs.map(c => {
    return [sheetSafe(c.name), c.hex, hexToRgb(c.hex).join(', '), cmykOf(c).join(', ')].join('\t');
  })].join('\n');

/* ---------- binary writer ---------- */
class Bytes {
  a: number[] = [];
  u16(v: number) { this.a.push((v >> 8) & 255, v & 255); return this; }
  u32(v: number) { return this.u16((v >>> 16) & 65535).u16(v & 65535); }
  f32(v: number) { const d = new DataView(new ArrayBuffer(4)); d.setFloat32(0, v); for (let i = 0; i < 4; i++) this.a.push(d.getUint8(i)); return this; }
  ascii(s: string) { for (const c of s) this.a.push(c.charCodeAt(0)); return this; }
  /** Length-prefixed, null-terminated UTF-16BE. */
  utf16(s: string) { this.u16(s.length + 1); return this.chars(s); }
  chars(s: string) { for (let i = 0; i < s.length; i++) this.u16(s.charCodeAt(i)); return this.u16(0); }
  block(type: number, b?: Bytes) { this.u16(type).u32(b ? b.a.length : 0); if (b) for (const x of b.a) this.a.push(x); return this; }
  get out() { return new Uint8Array(this.a); }
}
export function ase(cs: Colour[]) {
  const w = new Bytes().ascii('ASEF').u16(1).u16(0).u32(cs.length * 2 + 4);
  for (const mode of ['RGB', 'CMYK'] as const) {
    w.block(0xc001, new Bytes().utf16(mode));
    for (const c of cs) {
      const b = new Bytes().utf16(clean(c.name)).ascii(mode.padEnd(4));
      (mode === 'RGB' ? hexToRgb(c.hex).map(v => v / 255) : cmykExact(c).map(v => v / 100)).forEach(v => b.f32(v));
      w.block(0x0001, b.u16(2)); // 2 = normal process colour
    }
    w.block(0xc002);
  }
  return w.out;
}
export function readAse(buf: ArrayBuffer): Found[] {
  const d = new DataView(buf), out: Found[] = [];
  const str = (p: number, n: number) => String.fromCharCode(...new Uint8Array(buf, p, n));
  if (buf.byteLength < 12 || str(0, 4) !== 'ASEF') throw new Error('Not an Adobe Swatch Exchange file');
  let p = 12;
  while (p + 6 <= buf.byteLength) {
    const type = d.getUint16(p), len = d.getUint32(p + 2), q = p + 6;
    p = q + len;
    if (type !== 1 || p > buf.byteLength) continue;
    const n = d.getUint16(q);
    let name = '';
    for (let i = 0; i < n - 1; i++) name += String.fromCharCode(d.getUint16(q + 2 + i * 2));
    const at = q + 2 + n * 2, model = str(at, 4).trim(), f = (i: number) => d.getFloat32(at + 4 + i * 4);
    let hex: string, cmyk: CMYK | undefined;
    if (model === 'RGB') hex = rgbToHex([f(0), f(1), f(2)].map(v => v * 255));
    else if (model === 'CMYK') { cmyk = [0, 1, 2, 3].map(i => +(f(i) * 100).toFixed(3)) as CMYK; hex = rgbToHex(inkToRgb(cmyk)); }
    else if (model === 'LAB') hex = labToHex(f(0) * 100, f(1), f(2));
    else if (/^gray$/i.test(model)) hex = rgbToHex([f(0), f(0), f(0)].map(v => v * 255));
    else continue;
    // Our own files hold each colour twice, in RGB and CMYK folders: join them back into one swatch.
    const twin = cmyk && out.find(o => o.name === name && !o.cmyk);
    if (twin) twin.cmyk = cmyk;
    else if (!out.some(o => o.hex === hex)) out.push({ hex, name, cmyk });
  }
  return out;
}
/** Photoshop swatches: version 1 then version 2 (with names), as Photoshop itself writes them. */
export function aco(cs: Colour[]) {
  const w = new Bytes();
  for (const v of [1, 2]) {
    w.u16(v).u16(cs.length);
    for (const c of cs) {
      w.u16(0); hexToRgb(c.hex).forEach(x => w.u16(x * 257)); w.u16(0);
      if (v === 2) w.u32(c.name.length + 1).chars(c.name);
    }
  }
  return w.out;
}

/** Procreate palettes hold 30 colours, so longer ones become several files. */
export function procreate(cs: Colour[], name = 'Palette') {
  const sets = Array.from({ length: Math.ceil(cs.length / 30) }, (_, i) => cs.slice(i * 30, i * 30 + 30));
  return sets.map((s, i) => {
    const title = sets.length > 1 ? `${name} ${i + 1}` : name;
    const swatches = s.map(c => { const [h, sat, v] = chroma(c.hex).hsv(); return { hue: (Number.isNaN(h) ? 0 : h) / 360, saturation: sat, brightness: v, alpha: 1, colorSpace: 0 }; });
    return { file: slug(title) + '.swatches', data: zip('Swatches.json', new TextEncoder().encode(JSON.stringify([{ name: title, swatches }]))) };
  });
}

/* ---------- swatch sheet ---------- */
export const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export function sheet(cs: Colour[]) {
  const cols = Math.min(4, Math.max(cs.length > 4 ? 3 : cs.length, 1)), W = 360, H = 380, P = 40, rows = Math.ceil(cs.length / cols);
  const w = cols * W + P * 2, h = rows * H + P * 2;
  const F = 'font-family="Helvetica Neue, Helvetica, Arial, sans-serif"';
  const body = cs.map((c, i) => {
    const x = P + (i % cols) * W, y = P + Math.floor(i / cols) * H, name = c.name.length > 28 ? c.name.slice(0, 27) + '…' : c.name;
    return `<g id="${esc(name)}"><rect x="${x}" y="${y}" width="${W - 20}" height="220" fill="${c.hex}"${readable(c.hex) === '#000000' ? ' stroke="#D9D9D9"' : ''}/>` +
      `<text x="${x}" y="${y + 254}" font-size="22" font-weight="700" fill="#111111" ${F}>${esc(name)}</text>` +
      [c.hex, 'RGB ' + hexToRgb(c.hex).join(' '), 'CMYK ' + cmykOf(c).join(' ')].map((t, j) => `<text x="${x}" y="${y + 284 + j * 24}" font-size="16" fill="#555555" ${F}>${t}</text>`).join('') + '</g>';
  }).join('');
  return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#FFFFFF"/>${body}</svg>` };
}
export async function sheetPng(cs: Colour[]) {
  const { w, h, svg } = sheet(cs), img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const k = Math.min(2, 8000 / Math.max(w, h)), cv = document.createElement('canvas');
  cv.width = w * k; cv.height = h * k;
  cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise<Blob>((ok, no) => cv.toBlob(b => (b ? ok(b) : no(new Error('PNG failed'))), 'image/png'));
}

/* ---------- saving ---------- */
const crc = (b: Uint8Array) => {
  let c = ~0;
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
};
/** A one-file, uncompressed zip. */
export function zip(name: string, data: Uint8Array) {
  const n = new TextEncoder().encode(name), s = crc(data), L = data.length;
  const le = (...p: [number, number][]) => p.flatMap(([v, z]) => Array.from({ length: z }, (_, i) => (v >>> (8 * i)) & 255));
  const common: [number, number][] = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x5c21, 2], [s, 4], [L, 4], [L, 4], [n.length, 2], [0, 2]];
  const head = [...le([0x04034b50, 4], ...common), ...n];
  const dir = [...le([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [0, 4]), ...n];
  const end = le([0x06054b50, 4], [0, 2], [0, 2], [1, 2], [1, 2], [dir.length, 4], [head.length + L, 4], [0, 2]);
  const out = new Uint8Array(head.length + L + dir.length + end.length);
  out.set(head); out.set(data, head.length); out.set(dir, head.length + L); out.set(end, head.length + L + dir.length);
  return out;
}
export const hosted = !!window.claude;
/** Saves directly when run standalone. Published on claude.ai, unusual file types travel inside a .zip. */
export async function save(filename: string, data: string | Uint8Array | Blob): Promise<string> {
  if (hosted) {
    const d = await window.claude!.use('downloads');
    if (!d) return 'Downloads are not available in this view. Open the standalone file instead.';
    let zipped = false;
    if (!/\.(png|svg|txt|json)$/.test(filename)) {
      const raw = typeof data === 'string' ? new TextEncoder().encode(data) : data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data;
      data = zip(filename, raw); filename = filename.replace(/\.\w+$/, '') + '.zip'; zipped = true;
    }
    try { await d.save({ filename, data }); return zipped ? `Saved ${filename}. Unzip it to get your file.` : `Saved ${filename}`; }
    catch (e: any) { return e?.code === 'declined' ? 'Download cancelled' : 'That file could not be saved here. Try the standalone file.'; }
  }
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data as BlobPart]));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return `Saved ${filename}`;
}
/** Copies a formatted table, with plain text alongside for apps that cannot take it. */
export async function copyRich(html: string, text: string) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    return true;
  } catch { /* older browsers and some embeds: use the copy event instead */ }
  const d = document.createElement('div');
  d.textContent = '.'; d.style.cssText = 'position:fixed;opacity:0;user-select:text';
  document.body.append(d);
  getSelection()?.selectAllChildren(d);
  let sent = false;
  const f = (e: ClipboardEvent) => { e.preventDefault(); e.stopPropagation(); e.clipboardData!.setData('text/html', html); e.clipboardData!.setData('text/plain', text); sent = true; };
  document.addEventListener('copy', f, true);
  try { sent = document.execCommand('copy') && sent; } catch { sent = false; }
  document.removeEventListener('copy', f, true);
  getSelection()?.removeAllRanges(); d.remove();
  return sent;
}
export async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  const t = Object.assign(document.createElement('textarea'), { value: text });
  t.style.cssText = 'position:fixed;opacity:0';
  document.body.append(t); t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* blocked */ }
  t.remove();
  return ok;
}
