import { chroma, rgbToHex } from './color';

export async function loadImage(file: Blob): Promise<{ url: string; canvas: HTMLCanvasElement }> {
  const src = URL.createObjectURL(file), img = new Image();
  img.src = src;
  try { await img.decode(); } catch { URL.revokeObjectURL(src); throw new Error('That image could not be read'); }
  const iw = img.naturalWidth || 800, ih = img.naturalHeight || 800, k = Math.min(1, 4096 / Math.max(iw, ih)); // big enough to keep a screenshot pixel-exact
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(iw * k)); canvas.height = Math.max(1, Math.round(ih * k));
  canvas.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { url: src, canvas };
}
export const canCapture = () => !window.claude && !!navigator.mediaDevices?.getDisplayMedia;
/** One still frame of whatever screen or window the person chooses. Sharing stops straight away. */
export async function captureScreen(): Promise<Blob> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'monitor' }, audio: false } as DisplayMediaStreamOptions);
  try {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.srcObject = stream;
    await v.play();
    await new Promise(r => setTimeout(r, 500)); // lets the browser's own sharing dialog leave the picture
    if (!v.videoWidth) throw new Error('The screen could not be read');
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    return await new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('The screen could not be read'))), 'image/png'));
  } finally { stream.getTracks().forEach(t => t.stop()); }
}
/** Quantises pixels into 4-bit-per-channel buckets, then keeps the most common that are visibly different. */
export function extractColorsFromImage(source: HTMLCanvasElement, count = 6): string[] {
  const k = Math.min(1, 200 / Math.max(source.width, source.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(source.width * k)); c.height = Math.max(1, Math.round(source.height * k));
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(source, 0, 0, c.width, c.height);
  const px = x.getImageData(0, 0, c.width, c.height).data, map = new Map<number, number[]>();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const key = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
    const b = map.get(key) ?? [0, 0, 0, 0];
    b[0]++; b[1] += px[i]; b[2] += px[i + 1]; b[3] += px[i + 2];
    map.set(key, b);
  }
  const ranked = [...map.values()].map(([n, r, g, b]) => {
    const hex = rgbToHex([r / n, g / n, b / n]);
    // A small lift for vivid colours, so an accent is not lost behind a big plain background.
    return { hex, score: n * (1 + 6 * chroma(hex).oklch()[1]) };
  }).sort((a, b) => b.score - a.score).slice(0, 400);
  const out: string[] = [];
  for (const gap of [16, 9, 5]) for (const { hex } of ranked) {
    if (out.length >= count) return out;
    if (out.every(o => chroma.deltaE(o, hex) > gap)) out.push(hex);
  }
  return out;
}
