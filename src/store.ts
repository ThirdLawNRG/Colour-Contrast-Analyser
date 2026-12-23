import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { CMYK, Colour, Found, make, normaliseHex, parseFound, uid } from './utils/color';
import { hosted } from './utils/files';
import type { Print } from './print';

export const MAX = 60;
const KEY = 'colour-workbench', LIB = KEY + '-library', PREV = KEY + '-previous';
const read = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const valid = (x: any): Colour[] | null => {
  if (!Array.isArray(x)) return null;
  const cs = x.filter(c => c && typeof c.name === 'string' && typeof c.hex === 'string' && normaliseHex(c.hex))
    .map(c => ({ id: String(c.id), hex: normaliseHex(c.hex)!, name: c.name, named: !!c.named, locked: !!c.locked,
      cmyk: Array.isArray(c.cmyk) && c.cmyk.length === 4 && c.cmyk.every(Number.isFinite) ? c.cmyk : undefined }));
  return cs.length ? cs : null;
};
const SAMPLE = ['#3B82F6', '#10B981', '#EF4444', '#F59E0B', '#6366F1'];

/* ---------- links ----------
   On a website:            ?colors=F4EDE1,1D2B53&names=Brand Cream|&cmyk=|100-80-10-40
   In a file or on claude.ai: #c-F4EDE1-n<name as UTF-8 hex>-1D2B53-k100x80x10x40  (letters, digits and hyphens only) */
const hashMode = () => hosted || location.protocol === 'file:';
const num = (v: number) => String(+v.toFixed(1));
const toHash = (cs: Colour[]) => cs.length ? 'c-' + cs.map(c => [c.hex.slice(1),
  c.named && 'n' + [...new TextEncoder().encode(c.name)].map(b => b.toString(16).padStart(2, '0')).join(''),
  c.cmyk && 'k' + c.cmyk.map(num).join('x').replace(/\./g, 'p')].filter(Boolean).join('-')).join('-') : '';
const toQuery = (cs: Colour[]) => {
  if (!cs.length) return '';
  const q = ['colors=' + cs.map(c => c.hex.slice(1)).join(',')];
  if (cs.some(c => c.named)) q.push('names=' + cs.map(c => (c.named ? encodeURIComponent(c.name.replace(/\|/g, '/')) : '')).join('|'));
  if (cs.some(c => c.cmyk)) q.push('cmyk=' + cs.map(c => c.cmyk?.map(num).join('-') ?? '').join('|'));
  return '?' + q.join('&');
};
const build = (_: string, v: number[]) => (v.length === 4 && v.every(x => x >= 0 && x <= 100) ? (v as CMYK) : undefined);
export function fromUrl(): Colour[] {
  const out: Colour[] = [], push = (hex: string | null, name?: string, k?: number[]) => {
    if (hex && out.length < MAX && !out.some(c => c.hex === hex)) out.push(make({ hex, name: name?.trim().slice(0, 80) || undefined, cmyk: k && build(hex, k) }));
  };
  const q = new URLSearchParams(location.search), list = q.get('colors');
  if (list) {
    const names = (q.get('names') ?? '').split('|'), inks = (q.get('cmyk') ?? '').split('|');
    list.split(/[,-]/).forEach((h, i) => push(normaliseHex(h), names[i], inks[i] ? inks[i].split('-').map(Number) : undefined));
  } else if (/^#c-/.test(location.hash)) {
    let cur: { hex: string; name?: string; k?: number[] } | null = null;
    const flush = () => { if (cur) push(cur.hex, cur.name, cur.k); cur = null; };
    for (const t of location.hash.slice(3).split('-')) {
      const hex = normaliseHex(t);
      if (hex) { flush(); cur = { hex }; }
      else if (cur && /^n([0-9a-f]{2})+$/.test(t)) cur.name = new TextDecoder().decode(Uint8Array.from(t.slice(1).match(/../g)!, x => parseInt(x, 16)));
      else if (cur && t[0] === 'k') cur.k = t.slice(1).replace(/p/g, '.').split('x').map(Number);
    }
    flush();
  }
  return out;
}
const hexes = (cs: Colour[]) => cs.map(c => c.hex).join();
export const previous = {
  get: () => valid(read(PREV)?.palette),
  clear: () => { try { localStorage.removeItem(PREV); } catch { /* blocked */ } },
  /** Sets your own palette aside when a link opens over it. Nothing is ever silently dropped. */
  keep(mine: Colour[], link: Colour[]) {
    const old = read(PREV), oldPalette = valid(old?.palette);
    if (oldPalette && hexes(mine) === old.link) return void write(PREV, { palette: oldPalette, link: hexes(link) });
    if (oldPalette) library.store([{ id: uid(), name: 'Recovered palette', colours: oldPalette }, ...library.list()]);
    write(PREV, { palette: mine, link: hexes(link) });
  },
};

const mem = new Map<string, unknown>();
/** useState that remembers its value when a tab closes and opens again. */
export function useSticky<T>(key: string, init: T | (() => T)) {
  const [v, setV] = useState<T>(() => (mem.has(key) ? (mem.get(key) as T) : init instanceof Function ? init() : init));
  const set = useCallback((n: T | ((p: T) => T)) => setV(p => { const x = n instanceof Function ? n(p) : n; mem.set(key, x); return x; }), [key]);
  return [v, set] as const;
}

/** Reads a remembered setting from outside the component that owns it. */
export const peek = <T,>(key: string, or: T): T => (mem.has(key) ? (mem.get(key) as T) : or);

function initial(): Colour[] {
  const hot = valid(window.claude?.hot?.data?.palette);
  if (hot) return hot;
  const saved = valid(read(KEY));
  const link = fromUrl();
  if (link.length) {
    // The same palette (or an older link that carries no names) is just this one reopening.
    if (saved && (toHash(saved) === toHash(link) || (hexes(saved) === hexes(link) && link.every(c => !c.named && !c.cmyk)))) return saved;
    if (saved) previous.keep(saved, link);
    return link;
  }
  return saved ?? SAMPLE.map(hex => make({ hex }));
}

type S = { past: Colour[][]; now: Colour[]; next: Colour[][]; tag: string; at: number };
type A = { t: 'set'; to: (c: Colour[]) => Colour[]; tag: string; at: number } | { t: 'undo' } | { t: 'redo' };
function reduce(s: S, a: A): S {
  if (a.t === 'undo') return s.past.length ? { past: s.past.slice(0, -1), now: s.past.at(-1)!, next: [s.now, ...s.next], tag: '', at: 0 } : s;
  if (a.t === 'redo') return s.next.length ? { past: [...s.past, s.now], now: s.next[0], next: s.next.slice(1), tag: '', at: 0 } : s;
  const now = a.to(s.now);
  if (now === s.now) return s;
  // Fast edits to one field (typing a name) undo as a single step.
  const merge = !!a.tag && a.tag === s.tag && a.at - s.at < 1200;
  return { past: merge ? s.past : [...s.past.slice(-99), s.now], now, next: [], tag: a.tag, at: a.at };
}

export type Saved = { id: string; name: string; colours: Colour[] };
export const library = {
  list: (): Saved[] => (Array.isArray(read(LIB)) ? read(LIB) : []).map((p: any) => ({ id: String(p?.id), name: String(p?.name), colours: valid(p?.colours) ?? [] })).filter((p: Saved) => p.colours.length),
  store: (l: Saved[]) => write(LIB, l),
};

export function useStore() {
  const [s, send] = useReducer(reduce, null, () => ({ past: [], now: initial(), next: [], tag: '', at: 0 }));
  const live = useRef(s.now); live.current = s.now;
  const set = useCallback((to: (c: Colour[]) => Colour[], tag = '') => send({ t: 'set', to, tag, at: Date.now() }), []);
  useEffect(() => {
    write(KEY, s.now);
    try {
      const u = new URL(location.href);
      if (hashMode()) u.hash = toHash(s.now);
      else { u.hash = ''; u.search = toQuery(s.now); }
      history.replaceState(null, '', u);
    } catch { /* some embeds forbid it */ }
  }, [s.now]);
  useEffect(() => { try { window.claude?.hot?.snapshot?.(() => ({ palette: live.current })); } catch { /* optional */ } }, []);
  return useMemo(() => {
    const add = (found: Found[] | string, replace = false) => {
      const f = typeof found === 'string' ? parseFound(found, true) : found;
      const base = replace ? [] : live.current, have = new Set(base.map(c => c.hex));
      const fresh = f.filter(x => !have.has(x.hex) && !!have.add(x.hex)).slice(0, MAX - base.length).map(make);
      if (fresh.length) { live.current = [...base, ...fresh]; const v = live.current; set(() => v); }
      return { found: f.length, added: fresh.length, full: base.length + fresh.length >= MAX };
    };
    return {
      palette: s.now, set, add,
      /** Starts a new palette from these colours. Locked ones stay; returns how many did. */
      fill: (found: Found[]) => {
        const kept = live.current.filter(c => c.locked), have = new Set(kept.map(c => c.hex));
        const next = [...kept, ...found.filter(f => !have.has(f.hex) && !!have.add(f.hex)).map(make)].slice(0, MAX);
        live.current = next; set(() => next);
        return kept.length;
      }, canUndo: s.past.length > 0, canRedo: s.next.length > 0,
      undo: () => send({ t: 'undo' }), redo: () => send({ t: 'redo' }),
      edit: (id: string, patch: Partial<Colour>, tag = '') => set(cs => cs.map(c => (c.id === id ? { ...c, ...patch } : c)), tag),
      remove: (id: string) => set(cs => cs.filter(c => c.id !== id)),
    };
  }, [s, set]);
}
export type Store = ReturnType<typeof useStore> & { say: (m: string) => void; copy: (text: string, what?: string) => void; spin: () => void; openFiles: () => void; goPalette: () => void; print: Print };
export const Ctx = createContext<Store>(null!);
export const useApp = () => useContext(Ctx);
/** Separate from Ctx, whose lower half updates a moment late: print controls must answer at once. */
export const PrintCtx = createContext<Print>(null!);
