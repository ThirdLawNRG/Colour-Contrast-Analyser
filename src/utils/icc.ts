import type { CMYK, RGB } from './color';

export type Intent = 'relative' | 'perceptual';
export interface PrintProfile {
  name: string;
  toCmyk(hex: string): CMYK;
  /** Ink back to screen colour. With `paper`, the stock's own tint is shown too. */
  toRgb(c: number[], paper?: boolean): RGB;
  close(): void;
}
const BPC = 0x2000, EXACT = 0x0100; // black point compensation (Adobe's default); no table shortcuts
const bytes = (dataUrl: string) => Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), c => c.charCodeAt(0));

let engine: Promise<{ L: typeof import('../vendor/lcms.js'); m: any }> | null = null;
const load = () => (engine ??= (async () => {
  const [L, w] = await Promise.all([import('../vendor/lcms.js'), import('../vendor/lcms-wasm.bin?inline')]);
  return { L, m: await L.instantiate({ wasmBinary: bytes(w.default), locateFile: n => n }) };
})().catch(e => { engine = null; throw e; }));

export async function openProfile(data: Uint8Array, intent: Intent): Promise<PrintProfile> {
  const tag = (o: number) => String.fromCharCode(...data.subarray(o, o + 4));
  if (data.length < 132 || tag(36) !== 'acsp') throw new Error('That is not an ICC profile');
  if (tag(16) !== 'CMYK') throw new Error(`That profile is for ${tag(16).trim() || 'another'} colour. Load a CMYK printing profile.`);
  const { L, m } = await load();
  // Profiles can be megabytes, so they go on the heap; the library's own helper uses the small stack.
  const p = m._malloc(data.length);
  m.HEAPU8.set(data, p);
  const cmyk = m._cmsOpenProfileFromMem(p, data.length);
  m._free(p);
  if (!cmyk) throw new Error('That profile is damaged or not supported');
  const srgb = m.cmsCreate_sRGBProfile(), rel = L.INTENT_RELATIVE_COLORIMETRIC;
  const out = m.cmsCreateTransform(srgb, L.TYPE_RGB_16, cmyk, L.TYPE_CMYK_16, intent === 'perceptual' ? L.INTENT_PERCEPTUAL : rel, BPC | EXACT);
  const back = m.cmsCreateTransform(cmyk, L.TYPE_CMYK_16, srgb, L.TYPE_RGB_16, rel, BPC | EXACT);
  const sheet = m.cmsCreateTransform(cmyk, L.TYPE_CMYK_16, srgb, L.TYPE_RGB_16, L.INTENT_ABSOLUTE_COLORIMETRIC, EXACT);
  const all = [out, back, sheet];
  const close = () => { all.forEach(t => t && m.cmsDeleteTransform(t)); m.cmsCloseProfile(cmyk); m.cmsCloseProfile(srgb); };
  if (!out || !back || !sheet) { close(); throw new Error('That profile cannot convert into CMYK. Ask your printer for their output profile.'); }
  let name = '';
  try { name = m.cmsGetProfileInfoASCII(cmyk, L.cmsInfoDescription, 'en', 'US').replace(/\0+$/, '').trim(); } catch { /* unnamed */ }
  const cache = new Map<string, CMYK>(), seen = new Map<string, RGB>();
  return {
    name: name || 'CMYK profile', close,
    toCmyk(hex) {
      let c = cache.get(hex);
      if (!c) {
        const v = m.cmsDoTransform(out, new Uint16Array([1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) * 257)), 1);
        cache.set(hex, (c = Array.from(v as Uint16Array, x => (x / 65535) * 100) as CMYK));
      }
      return c;
    },
    toRgb(c, paper) {
      const key = c.join() + (paper ? 'p' : '');
      let r = seen.get(key);
      if (!r) { if (seen.size > 5000) seen.clear(); seen.set(key, (r = Array.from(m.cmsDoTransform(paper ? sheet : back, new Uint16Array(c.map(v => Math.round((Math.min(100, Math.max(0, v)) / 100) * 65535))), 1) as Uint16Array, x => Math.round(x / 257)) as RGB)); }
      return r;
    },
  };
}
export const coated = async () => bytes((await import('../vendor/FOGRA39L_coated.icc?inline')).default);

/* ---------- the person's own profile, kept in this browser ---------- */
const db = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('colour-workbench', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => {
  const d = await db();
  return new Promise<T>((ok, no) => { const r = f(d.transaction('files', mode).objectStore('files')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
};
export const ownProfile = {
  get: () => run<Uint8Array | undefined>('readonly', s => s.get('profile')).catch(() => undefined),
  set: (b: Uint8Array) => run('readwrite', s => s.put(b, 'profile')).then(() => true, () => false),
};
