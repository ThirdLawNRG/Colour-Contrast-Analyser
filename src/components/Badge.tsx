import { CircleCheck, CircleX } from 'lucide-react';
import { Level } from '../utils/color';

/** Emerald 700 and red 700 rather than 500: white on emerald 500 is only 2.5:1 and would fail its own test. */
export function Badge({ level, label, compact }: { level: Level; label?: string; compact?: boolean }) {
  const ok = level !== 'Fail', Icon = ok ? CircleCheck : CircleX;
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border border-white/20 font-bold uppercase tracking-wide text-white ${
      ok ? 'bg-emerald-700 shadow-[0_0_15px_rgba(16,185,129,0.3)]' : 'bg-red-700 shadow-[0_0_15px_rgba(239,68,68,0.3)]'
    } ${compact ? 'gap-1 px-1.5 py-0.5 text-[10px]' : 'gap-1.5 px-2.5 py-1 text-xs'}`}>
      <Icon aria-hidden size={compact ? 11 : 14} strokeWidth={2.5} />
      {label && <span className="font-medium normal-case tracking-normal">{label}</span>}{level}
    </span>
  );
}
