/**
 * Branches: named versions of the script that live beside each other.
 *
 * `scriptText` is always the text of the branch that is open. The other branches keep their own text in `branches`. A project
 * without branches has none of these fields and works as before; "Main" gets its entry when the first branch is made.
 */
import { makeProposal, type ChangeProposal } from './changeCards.ts';
import type { AuteurBranch, AuteurScriptState } from './types.ts';

export const MAIN_BRANCH = 'main';
const MAX_NAME = 60;

export const activeBranchId = (state: AuteurScriptState): string => state.activeBranchId ?? MAIN_BRANCH;

/** All branches with their current text; the open one shows the text in the editor. */
export const listBranches = (state: AuteurScriptState): AuteurBranch[] => {
  const open = activeBranchId(state);
  const saved = state.branches?.length ? state.branches : [{ id: MAIN_BRANCH, name: 'Main', scriptText: state.scriptText, updatedAt: '' }];
  return saved.map((branch) => (branch.id === open ? { ...branch, scriptText: state.scriptText } : branch));
};

const cleanName = (state: AuteurScriptState, name: string, except?: string): string => {
  const plain = name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  if (!plain) throw new Error('Give the branch a name.');
  if (listBranches(state).some((branch) => branch.id !== except && branch.name.toLowerCase() === plain.toLowerCase())) throw new Error(`There is already a branch called "${plain}".`);
  return plain;
};

/** Makes a copy of the open script under a new name and opens it. */
export const createBranch = (state: AuteurScriptState, name: string): AuteurScriptState => {
  const now = new Date().toISOString();
  const branch: AuteurBranch = { id: `branch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, name: cleanName(state, name), scriptText: state.scriptText, updatedAt: now };
  return { ...state, branches: [...listBranches(state), branch], activeBranchId: branch.id };
};

export const switchBranch = (state: AuteurScriptState, id: string): AuteurScriptState => {
  const all = listBranches(state);
  const target = all.find((branch) => branch.id === id);
  if (!target) throw new Error('This branch does not exist.');
  const open = activeBranchId(state);
  if (id === open) return state;
  const now = new Date().toISOString();
  // Waiting change cards belong to the text they were made for.
  const { proposal: _dropped, ...rest } = state;
  return { ...rest, branches: all.map((branch) => (branch.id === open ? { ...branch, updatedAt: now } : branch)), activeBranchId: id, scriptText: target.scriptText };
};

export const renameBranch = (state: AuteurScriptState, id: string, name: string): AuteurScriptState => {
  const plain = cleanName(state, name, id);
  return { ...state, branches: listBranches(state).map((branch) => (branch.id === id ? { ...branch, name: plain } : branch)) };
};

/** The open branch and Main cannot be deleted. */
export const deleteBranch = (state: AuteurScriptState, id: string): AuteurScriptState => {
  if (id === MAIN_BRANCH) throw new Error('Main cannot be deleted.');
  if (id === activeBranchId(state)) throw new Error('Open another branch first.');
  return { ...state, branches: listBranches(state).filter((branch) => branch.id !== id) };
};

/** What the other branch has different, as change cards for the open script. Nothing is taken over until a card is accepted. */
export const proposalFromBranch = (state: AuteurScriptState, id: string): ChangeProposal => {
  const other = listBranches(state).find((branch) => branch.id === id);
  if (!other || id === activeBranchId(state)) throw new Error('Choose another branch to take changes from.');
  return makeProposal(state.scriptText, other.scriptText, other.name, `Differences of the branch "${other.name}".`);
};
