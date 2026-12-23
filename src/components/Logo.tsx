import type { Colour } from '../utils/color';

const BRAND = ['#3B82F6', '#10B981', '#EF4444', '#F59E0B', '#6366F1'];
const STRIPES = BRAND.map((_, i) => {
  const a = 4 + i * 11.2, b = 4 + (i + 1) * 11.2 + (i < 4 ? 0.3 : 0), x = (y: number) => (34 + Math.sqrt(Math.max(0, 784 - (y - 32) ** 2))).toFixed(2);
  return `M34 ${a.toFixed(2)}H${x(a)}A28 28 0 0 1 ${x(b)} ${b.toFixed(2)}H34Z`;
});
/** The contrast symbol. Its second half wears the current palette; brand/ holds the fixed versions. */
export function Mark({ palette, size = 28 }: { palette: Colour[]; size?: number }) {
  const c = palette.length ? palette.map(p => p.hex) : BRAND;
  return (
    <svg aria-hidden viewBox="0 0 64 64" width={size} height={size} className="shrink-0">
      <path d="M30 4A28 28 0 0 0 30 60Z" fill="#fff" />
      {STRIPES.map((d, i) => <path key={i} d={d} fill={c[i % c.length]} style={{ transition: 'fill .3s' }} />)}
      <path d="M34 4.75A27.25 27.25 0 0 1 34 59.25" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1.5" />
    </svg>
  );
}
export const Logo = ({ palette, size, compact }: { palette: Colour[]; size?: number; compact?: boolean }) => (
  <span className="inline-flex items-center gap-2.5"><Mark palette={palette} size={size} />
    <span className={`whitespace-nowrap text-[17px] font-semibold tracking-[-0.035em] text-white ${compact ? 'max-sm:sr-only' : ''}`}>Colour contrast <em className="font-serif text-[18px] font-bold tracking-[-0.02em]">analyser</em></span></span>
);
