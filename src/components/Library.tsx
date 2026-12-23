import { RefObject, useEffect, useState } from 'react';
import { Save, Trash2, X } from 'lucide-react';
import { Saved, library, useApp } from '../store';
import { uid } from '../utils/color';

export function Library({ dialog }: { dialog: RefObject<HTMLDialogElement> }) {
  const { palette, set, say } = useApp(), [list, setList] = useState<Saved[]>(library.list), [name, setName] = useState('');
  useEffect(() => {
    const d = dialog.current!, io = new MutationObserver(() => { if (d.open) setList(library.list()); });
    io.observe(d, { attributes: true, attributeFilter: ['open'] });
    return () => io.disconnect();
  }, [dialog]);
  const store = (l: Saved[], msg: string) => { if (library.store(l)) { setList(l); say(msg); } else say('This browser is blocking storage, so palettes cannot be saved here.'); };
  return (
    <dialog ref={dialog} aria-labelledby="lib" onClick={e => { if (e.target === dialog.current) dialog.current!.close(); }} className="m-auto w-[min(560px,calc(100vw-32px))] rounded-2xl border border-white/15 bg-panel p-0 text-white">
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between"><h2 id="lib" className="h2">Saved palettes</h2><button className="icon" aria-label="Close" onClick={() => dialog.current!.close()}><X size={20} /></button></div>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); const n = name.trim() || `Palette ${list.length + 1}`; store([{ id: uid(), name: n, colours: palette }, ...list], `${n} saved`); setName(''); }}>
          <input id="lib-name" aria-label="Palette name" className="field flex-1" placeholder="Client or project name" value={name} onChange={e => setName(e.target.value)} /><button className="btn btn-main" disabled={!palette.length}><Save size={16} />Save current</button></form>
        {list.length ? <ul className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">{list.map(p => (
          <li key={p.id} className="flex items-center gap-2"><button className="flex flex-1 flex-col gap-2 rounded-xl border border-white/10 bg-canvas p-3 text-left hover:border-white/50" onClick={() => { set(() => p.colours); say(`${p.name} opened. Undo returns to the last palette.`); dialog.current!.close(); }}><span className="text-sm font-medium">{p.name}</span><span className="flex h-8 w-full overflow-hidden rounded-md">{p.colours.map(c => <span key={c.id} className="flex-1" style={{ background: c.hex }} />)}</span></button>
            <button className="icon" aria-label={`Delete ${p.name}`} onClick={() => store(list.filter(x => x !== p), `${p.name} deleted`)}><Trash2 size={18} /></button></li>))}</ul>
          : <p className="sub">Nothing saved yet. Palettes are kept in this browser only.</p>}
      </div>
    </dialog>
  );
}
