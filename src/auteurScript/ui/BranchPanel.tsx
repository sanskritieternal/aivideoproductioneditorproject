/** Branches: choose, make, rename and delete them, see two side by side, and take changes over as cards. */
import React, { useMemo, useState } from 'react';
import { activeBranchId, deleteBranch, listBranches, MAIN_BRANCH, renameBranch } from '../branches.ts';
import { sideBySide } from '../changeCards.ts';
import type { AuteurStudio } from './useAuteurStudio';

export const BranchPanel: React.FC<{ studio: AuteurStudio }> = ({ studio }) => {
  const { state } = studio;
  const branches = listBranches(state);
  const open = branches.find((branch) => branch.id === activeBranchId(state)) ?? branches[0];
  const [name, setName] = useState('');
  const [otherId, setOtherId] = useState('');
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null);
  const [toDelete, setToDelete] = useState('');
  const other = branches.find((branch) => branch.id === otherId && branch.id !== open.id) ?? branches.find((branch) => branch.id !== open.id);
  const rows = useMemo(() => (other ? sideBySide(open.scriptText, other.scriptText) : []), [open.scriptText, other]);
  const differences = rows.filter((row) => !row.same).length;

  return (
    <div className="space-y-4">
      <section aria-label="Branches" className="space-y-3 rounded-xl border border-line bg-panel p-4">
        <h2 className="text-sm font-semibold text-fg">Branches</h2>
        <p className="text-xs text-fg-muted">A branch is a second version of the script, for trying an idea. Your other versions stay as they are.</p>
        <ul className="space-y-2">{branches.map((branch) => (
          <li key={branch.id} className="flex flex-wrap items-center gap-2 text-sm text-fg">
            {rename?.id === branch.id ? (
              <><input className="app-input text-sm" aria-label="New name" value={rename.name} onChange={(event) => setRename({ id: branch.id, name: event.target.value })} />
                <button type="button" className="app-button app-secondary" onClick={() => studio.say(() => { studio.commit(renameBranch(studio.latest.current, branch.id, rename.name)); setRename(null); })}>Save name</button>
                <button type="button" className="app-button app-quiet" onClick={() => setRename(null)}>Cancel</button></>
            ) : toDelete === branch.id ? (
              <><span>Delete "{branch.name}"? Its text is lost.</span>
                <button type="button" className="app-button app-danger" onClick={() => studio.say(() => { setToDelete(''); studio.commit(deleteBranch(studio.latest.current, branch.id)); })}>Delete</button>
                <button type="button" className="app-button app-quiet" onClick={() => setToDelete('')}>Keep</button></>
            ) : (
              <><span className="min-w-[140px] font-semibold">{branch.name}</span>
                {branch.id === open.id ? <span className="text-xs text-success">Open now</span> : <button type="button" className="app-button app-secondary" onClick={() => studio.say(() => studio.openBranch(branch.id))}>Open</button>}
                <button type="button" className="app-button app-quiet" onClick={() => setRename({ id: branch.id, name: branch.name })}>Rename</button>
                {branch.id !== open.id && branch.id !== MAIN_BRANCH ? <button type="button" className="app-button app-quiet" onClick={() => setToDelete(branch.id)}>Delete</button> : null}</>
            )}
          </li>
        ))}</ul>
        <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); studio.say(() => { studio.newBranch(name); setName(''); }); }}>
          <input className="app-input min-w-[200px] text-sm" aria-label="Name of the new branch" placeholder="Dark ending" value={name} onChange={(event) => setName(event.target.value)} />
          <button type="submit" className="app-button app-primary" disabled={!name.trim()}>Copy "{open.name}" to a new branch</button>
        </form>
      </section>

      {other ? (
        <section aria-label="Side by side" className="space-y-3 rounded-xl border border-line bg-panel p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="text-xs text-fg-muted">Compare "{open.name}" with<select className="app-select mt-1 block text-sm text-fg" value={other.id} onChange={(event) => setOtherId(event.target.value)}>{branches.filter((branch) => branch.id !== open.id).map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
            <button type="button" className="app-button app-secondary" disabled={!differences} onClick={() => studio.say(() => studio.cardsFromBranch(other.id))}>Take changes from "{other.name}" as cards</button>
          </div>
          <p className="text-xs text-fg-muted">{differences ? `${differences} different line${differences === 1 ? '' : 's'}.` : 'The two are the same.'}</p>
          <div className="max-h-[60vh] overflow-auto rounded border border-line">
            <table className="w-full table-fixed text-sm text-fg">
              <thead className="sticky top-0 bg-raised"><tr><th scope="col" className="w-1/2 px-2 py-1 text-left text-xs">{open.name}</th><th scope="col" className="w-1/2 px-2 py-1 text-left text-xs">{other.name}</th></tr></thead>
              <tbody>{rows.map((row, i) => (
                <tr key={i}>
                  <td className={`whitespace-pre-wrap break-words border-l-2 px-2 py-0.5 align-top ${row.same ? 'border-transparent text-fg-muted' : row.left === undefined ? 'border-transparent' : 'border-danger bg-inset'}`}>{row.left || ' '}</td>
                  <td className={`whitespace-pre-wrap break-words border-l-2 px-2 py-0.5 align-top ${row.same ? 'border-transparent text-fg-muted' : row.right === undefined ? 'border-transparent' : 'border-success bg-inset'}`}>{row.right || ' '}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
};
