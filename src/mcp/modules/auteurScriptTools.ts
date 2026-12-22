/** MCP tools: Auteur Script Studio. An agent proposes changes as cards; accepting one needs the user's yes. */
import { createLivePageModule } from '../livePageTools.ts';
import { registerStudioToolModule } from '../toolModules.ts';

const recipe = { recipe: { type: 'string' as const, description: 'Id or name from info.recipes.' } };
const card = { cardId: { type: 'string' as const, description: 'Id from info.openCards.' } };
const branch = { branchId: { type: 'string' as const, description: 'Id from info.branches.' } };

export const AUTEUR_SCRIPT_TOOL_MODULE = createLivePageModule({
  id: 'auteur-script',
  label: 'Auteur Script Studio',
  prefix: 'auteur_script_',
  ns: 'auteurScript',
  workspace: 'AUTEUR_SCRIPT_STUDIO',
  pageName: 'Auteur Script Studio',
  settingsHelp: 'Key: evalModel (video model for check_clip).',
  actions: [
    { name: 'propose_text', action: 'proposeText', description: 'Propose a changed script. Give the whole new text; the differences become change cards (info.openCards). The script does not change.', parameters: { scriptText: { type: 'string' }, summary: { type: 'string', description: 'One line: what changes.' } }, required: ['scriptText'] },
    { name: 'ask_ai', action: 'askChanges', description: "Ask the user's text model for changes. The answer becomes change cards; the script does not change. The model can ask questions first (info.questions): call again with answers.", parameters: { instruction: { type: 'string' }, answers: { type: 'array', items: { type: 'string' }, description: 'Answers to info.questions, in the same order.' } }, required: ['instruction'], cost: 'paid' },
    { name: 'accept_card', action: 'acceptCard', description: 'Put one change card into the script. Show the user the before and after words first, and set confirm only after their yes for this card.', parameters: { ...card, confirm: { type: 'boolean', description: 'True only after the user said yes to this card.' } }, required: ['cardId', 'confirm'] },
    { name: 'refuse_card', action: 'refuseCard', description: 'Refuse one change card. The script does not change.', parameters: card, required: ['cardId'] },
    { name: 'run_recipe', action: 'runRecipe', description: 'Make the export text of a saved recipe, without a rewrite.', parameters: recipe, required: ['recipe'] },
    { name: 'rewrite_export', action: 'rewriteExport', description: 'Make the export text of a saved recipe and let the text model rewrite it for the video model of the recipe. The script does not change.', parameters: recipe, required: ['recipe'], cost: 'paid' },
    { name: 'load_clip', action: 'loadClip', description: 'Load the clip to check from an http or https address.', parameters: { url: { type: 'string' } }, required: ['url'] },
    { name: 'check_clip', action: 'checkClip', description: 'A video model watches the loaded clip and fills the grid: done, partly, missing or not checked for each thing the script asks. The result is kept (info.checks, info.latestCheck).', parameters: { beats: { type: 'array', items: { type: 'number' }, description: 'Beat numbers the clip should show. Left out: all.' } }, cost: 'paid' },
    { name: 'compare_checks', action: 'compareChecks', description: 'Compare two results cell by cell.', parameters: { beforeId: { type: 'string' }, afterId: { type: 'string' } }, required: ['beforeId', 'afterId'] },
    { name: 'new_branch', action: 'newBranch', description: 'Copy the open script to a new branch and open it.', parameters: { name: { type: 'string' } }, required: ['name'] },
    { name: 'open_branch', action: 'openBranch', description: 'Open another branch. The text of every branch is kept.', parameters: branch, required: ['branchId'] },
    { name: 'compare_branch', action: 'compareBranch', description: 'The lines that differ between the open branch (left) and another one (right).', parameters: branch, required: ['branchId'] },
    { name: 'cards_from_branch', action: 'cardsFromBranch', description: 'Make change cards from the differences of another branch. The script does not change.', parameters: branch, required: ['branchId'] },
  ],
});
registerStudioToolModule(AUTEUR_SCRIPT_TOOL_MODULE);
