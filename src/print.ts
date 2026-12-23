import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { setInks } from './utils/color';
import { Intent, PrintProfile, coated, openProfile, ownProfile } from './utils/icc';

export type Mode = 'coated' | 'own' | 'plain';
const KEY = 'colour-workbench-print';
const saved = (): { mode: Mode; intent: Intent; paper: boolean } => {
  let s: any = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* blocked */ }
  return { mode: ['coated', 'own', 'plain'].includes(s?.mode) ? s.mode : 'coated', intent: s?.intent === 'perceptual' ? 'perceptual' : 'relative', paper: !!s?.paper };
};
/** Holds the active printing profile. `rev` changes whenever CMYK values do, which redraws everything that shows them. */
export function usePrint() {
  const [set, setSet] = useState(saved), [name, setName] = useState('Plain conversion'), [error, setError] = useState(''), [rev, setRev] = useState(0), [own, setOwn] = useState<Uint8Array | null>(null), [ready, setReady] = useState(false);
  const open = useRef<PrintProfile | null>(null), turn = useRef(0);
  useEffect(() => { ownProfile.get().then(b => { if (b) setOwn(b); setReady(true); }); }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* blocked */ } }, [set]);
  useEffect(() => {
    if (!ready) return;
    const me = ++turn.current;
    const use = (p: PrintProfile | null, n: string) => { setInks(p); open.current?.close(); open.current = p; setName(n); setRev(r => r + 1); };
    if (set.mode === 'plain') { setError(''); return use(null, 'Plain conversion'); }
    if (set.mode === 'own' && !own) return setSet(s => ({ ...s, mode: 'coated' }));
    (async () => {
      try {
        const p = await openProfile(set.mode === 'own' ? own! : await coated(), set.intent);
        if (me !== turn.current) return p.close();
        setError(''); use(p, set.mode === 'coated' ? 'Coated FOGRA39' : p.name);
      } catch (e) {
        if (me !== turn.current) return;
        use(null, 'Plain conversion');
        setError(set.mode === 'own' && e instanceof Error ? e.message : 'Colour conversion could not start in this browser, so CMYK values are plain conversions.');
      }
    })();
  }, [set.mode, set.intent, own, ready]);
  /** Checks a profile before keeping it, so a bad file never replaces a good one. */
  const load = useCallback(async (f: File) => {
    const b = new Uint8Array(await f.arrayBuffer()), p = await openProfile(b, 'relative'), n = p.name;
    p.close();
    const kept = await ownProfile.set(b);
    setOwn(b); setSet(s => ({ ...s, mode: 'own' }));
    return { name: n, kept };
  }, []);
  const change = useCallback((p: Partial<ReturnType<typeof saved>>) => setSet(s => ({ ...s, ...p })), []);
  return useMemo(() => ({ ...set, name, error, rev, hasOwn: !!own, load, change }), [set, name, error, rev, own, load, change]);
}
export type Print = ReturnType<typeof usePrint>;
