import { Colour, Level, contrast, level, uiLevel, ratioText, readable } from './color';
import { esc, sheetSafe } from './files';

const FONT = 'font-family:Arial,Helvetica,sans-serif;font-size:10pt';
const LINE = 'border:1px solid #D0D0D0;padding:6px 8px;vertical-align:middle';
// Text format stops Excel reading a ratio such as 4.52:1 as a time.
const TEXT = "mso-number-format:'\\@'";
const word = (l: Level) => (l === 'Fail' || l === 'Pass' ? l : 'Pass ' + l);
const tint = (l: Level) => (l === 'Fail' ? '#B91C1C' : '#047857');
/** A cell whose fill and text colour are set both ways, so Word, Docs, Excel and Sheets all keep them. */
const cell = (html: string, bg = '#FFFFFF', fg = '#111111', extra = '', attr = '') =>
  `<td ${attr} bgcolor="${bg}" style="${LINE};${FONT};${TEXT};background-color:${bg};color:${fg};${extra}"><font color="${fg}">${html}</font></td>`;
const head = (html: string) => cell(`<b>${html}</b>`, '#F0F0F0');
const name = (c: Colour) => esc(sheetSafe(c.name));
const label = (c: Colour, attr = '') => cell(`<b>${name(c)}</b><br style="mso-data-placement:same-cell">${c.hex}`, c.hex, readable(c.hex), '', attr);
const table = (rows: string[]) => `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse">${rows.map(r => `<tr>${r}</tr>`).join('')}</table>`;

/** Rows are backgrounds, columns are text. Each background takes a sample row and a result row. */
export function gridHtml(cs: Colour[]) {
  const mid = 'text-align:center';
  return table([
    head('Background \\ Text') + cs.map(c => label(c)).join(''),
    ...cs.flatMap(bg => [
      label(bg, 'rowspan="2"') + cs.map(fg => (fg === bg ? cell('', '#F0F0F0') : cell('<b>Aa</b>', bg.hex, fg.hex, mid + ';font-size:16pt'))).join(''),
      cs.map(fg => {
        if (fg === bg) return cell('', '#F0F0F0');
        const r = contrast(fg.hex, bg.hex), br = '<br style="mso-data-placement:same-cell">';
        return cell(`<b>${ratioText(r)}</b>${br}<font color="${tint(level(r))}">Normal: ${word(level(r))}</font>${br}<font color="${tint(level(r, true))}">Large: ${word(level(r, true))}</font>${br}<font color="${tint(uiLevel(r))}">Icons, buttons: ${uiLevel(r)}</font>`, '#FFFFFF', '#111111', mid);
      }).join(''),
    ]),
  ]);
}

export const pairs = (cs: Colour[], passing = false) =>
  cs.flatMap((a, i) => cs.slice(i + 1).map(b => ({ a, b, r: contrast(a.hex, b.hex) }))).filter(p => !passing || p.r >= 4.5).sort((x, y) => y.r - x.r);
const COLS = ['Colour 1', 'HEX', 'Colour 2', 'HEX', 'Contrast', 'Normal text', 'Large text', 'Icons and buttons'];
/** One row per pairing, strongest first, with a sample each way round. */
export const listHtml = (cs: Colour[], passing = false) => table([
  ['Sample', 'Reversed', ...COLS].map(head).join(''),
  ...pairs(cs, passing).map(({ a, b, r }) => {
    const n = level(r), l = level(r, true);
    return cell('<b>Aa</b>', b.hex, a.hex, 'text-align:center;font-size:14pt') + cell('<b>Aa</b>', a.hex, b.hex, 'text-align:center;font-size:14pt') +
      cell(name(a)) + cell(a.hex) + cell(name(b)) + cell(b.hex) + cell(`<b>${ratioText(r)}</b>`) + cell(word(n), '#FFFFFF', tint(n)) + cell(word(l), '#FFFFFF', tint(l)) + cell(uiLevel(r), '#FFFFFF', tint(uiLevel(r)));
  }),
]);
const flat = (c: Colour) => sheetSafe(c.name);
export const listText = (cs: Colour[], passing = false) =>
  [COLS.join('\t'), ...pairs(cs, passing).map(({ a, b, r }) => [flat(a), a.hex, flat(b), b.hex, ratioText(r), word(level(r)), word(level(r, true)), uiLevel(r)].join('\t'))].join('\n');
export const gridText = (cs: Colour[]) =>
  [['Background \\ Text', ...cs.map(flat)].join('\t'), ...cs.map(bg => [flat(bg), ...cs.map(fg => { const r = contrast(fg.hex, bg.hex); return fg === bg ? '' : `${ratioText(r)} ${word(level(r))}`; })].join('\t'))].join('\n');

/** The grid as editable vectors, for Figma, Illustrator and InDesign. */
export function gridSvg(cs: Colour[]) {
  const W = 132, H = 134, L = 170, T = 78, P = 24, w = L + cs.length * W + P * 2, h = T + cs.length * H + P * 2;
  const F = 'font-family="Helvetica Neue, Helvetica, Arial, sans-serif"', cut = (s: string, n: number) => esc(s.length > n ? s.slice(0, n - 1) + '…' : s);
  const t = (x: number, y: number, s: number, txt: string, fill = '#111111', b = 400, a = 'start') => `<text x="${x}" y="${y}" font-size="${s}" font-weight="${b}" fill="${fill}" text-anchor="${a}" ${F}>${txt}</text>`;
  const box = (x: number, y: number, bw: number, bh: number, fill: string) => `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" fill="${fill}" stroke="#D9D9D9"/>`;
  let s = t(P, P + 44, 12, 'Rows: background', '#555555') + t(P, P + 60, 12, 'Columns: text', '#555555');
  cs.forEach((c, i) => { const x = P + L + i * W; s += box(x, P, W - 8, 24, c.hex) + t(x, P + 44, 13, cut(c.name, 17), '#111111', 700) + t(x, P + 60, 12, c.hex, '#555555'); });
  cs.forEach((bg, j) => {
    const y = P + T + j * H;
    s += box(P, y, 24, H - 10, bg.hex) + t(P + 34, y + 46, 13, cut(bg.name, 17), '#111111', 700) + t(P + 34, y + 63, 12, bg.hex, '#555555');
    cs.forEach((fg, i) => {
      if (fg === bg) return;
      const x = P + L + i * W, r = contrast(fg.hex, bg.hex), n = level(r), l = level(r, true);
      s += `<g>${box(x, y, W - 8, 48, bg.hex)}${t(x + (W - 8) / 2, y + 33, 24, 'Aa', fg.hex, 700, 'middle')}${t(x, y + 67, 14, ratioText(r), '#111111', 700)}${t(x, y + 84, 12, 'Normal: ' + word(n), tint(n))}${t(x, y + 100, 12, 'Large: ' + word(l), tint(l))}${t(x, y + 116, 12, 'Icons: ' + uiLevel(r), tint(uiLevel(r)))}</g>`;
    });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#FFFFFF"/>${s}</svg>`;
}
