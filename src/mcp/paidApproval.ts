/**
 * A person, not the agent, decides whether agent-started paid tools may run.
 *
 * A paid tool already needs `confirm: true`, but the agent supplies that itself, so it protects nothing against an agent that
 * simply sets it. This asks the user in the editor (a dialog an agent cannot click) the first time a paid tool is about
 * to run in a session; the answer holds until the editor is closed. It also applies the spending limits (spendGuard).
 *
 * No call ever waits for the dialog (APP-422). While the question is open every paid call is answered at once with
 * "waiting for approval" and is thrown away: nothing is queued, so a caller that gave up and tried again cannot have
 * its earlier tries run, and paid for, when the user says yes. After the yes the agent has to call again.
 *
 * No approver is installed in tests and headless runs, where paid tools behave as before. The editor installs one at start-up.
 */
import { checkSpend, describeSpendStatus, getSpendSettings, recordSpend, spendPrice } from '../services/spendGuard.ts';

export type PaidApprover = (info: { tool: string; limitsOn: boolean; /** A money limit is on and the price of this call is not known: the answer covers this one call. */ once?: boolean }) => Promise<boolean>;

/**
 * The project tools that spend. They are not module tools, so the editor wraps them with this list (audit F-0037).
 * paidTools.test.ts fails when a project tool says it spends and is missing here.
 */
export const PAID_PROJECT_TOOLS: ReadonlySet<string> = new Set([
  'project_generate', 'project_generate_outfits', 'project_plan_outfits', 'project_generate_shot_images', 'project_generate_shot_videos',
  'project_generate_reference_image', 'project_generate_reference_angle', 'project_generate_character_sheet', 'project_creature_workshop',
  'project_review_videos', 'project_review_continuity', 'project_record_narration', 'project_build_soundtrack',
]);

let approver: PaidApprover | null = null;
let approvedForSession = false;
let asking = false;
/** The user said no and no call has been told yet. */
let refused = false;
/** Rises when the approver is replaced, so an answer to an older question counts for nothing. */
let generation = 0;
/** One-call answers for calls whose price is not known: given, and not yet used. */
const granted = new Set<string>();
const refusedOnce = new Set<string>();
let askingOnce = '';

export const setPaidToolApprover = (next: PaidApprover | null): void => {
  approver = next;
  approvedForSession = false;
  asking = false;
  refused = false;
  generation += 1;
  granted.clear();
  refusedOnce.clear();
  askingOnce = '';
};

export const resetPaidApprovalForTests = (): void => setPaidToolApprover(null);

export type PaidGateResult = { ok: boolean; message?: string; approval?: 'waiting' | 'refused' };

const ask = (question: PaidApprover, tool: string): void => {
  asking = true;
  const asked = generation;
  const answer = (allowed: boolean) => {
    if (asked !== generation) return;
    asking = false;
    approvedForSession = allowed;
    refused = !allowed;
  };
  // A dialog that fails counts as a no.
  void new Promise<boolean>((resolve) => resolve(question({ tool, limitsOn: describeSpendStatus().limitsOn })))
    .then((allowed) => answer(allowed === true), () => answer(false));
};

/**
 * Called by the tool executor for a paid tool whose `confirm` is true, just before it runs.
 * Returns ok:false with a message the agent can pass on to the user.
 */
export const gatePaidTool = async (tool: string, options: { model?: unknown; /** The work behind the tool checks and counts the money itself (the project tools). */ countedInside?: boolean } = {}): Promise<PaidGateResult> => {
  // Priced by the model the call names (audit F-0086); a tool name has no price.
  const model = typeof options.model === 'string' && spendPrice(options.model) !== null ? options.model : undefined;
  const spend = checkSpend({ provider: model });
  if (!spend.ok) return { ok: false, message: spend.reason };
  if (approver && !options.countedInside && !model && getSpendSettings().maxCost > 0) return gateOneCall(approver, tool);
  if (approver && !approvedForSession) {
    if (refused) {
      // Told once without opening the question again; a later call asks anew.
      refused = false;
      return { ok: false, approval: 'refused', message: `The user did not allow paid tools to run, so ${tool} did not run and nothing was spent. Tell them what ${tool} would spend. Calling it again opens the question in the editor once more; do that only if they want it.` };
    }
    if (!asking) ask(approver, tool);
    return { ok: false, approval: 'waiting', message: `Waiting for approval in the editor: a dialog there asks the user to allow agent-started paid tools. ${tool} did NOT run, nothing was spent, and this call will not run later. Ask the user to answer the dialog, and call ${tool} again after they have allowed it.` };
  }
  if (!options.countedInside) recordSpend({ provider: model });
  return { ok: true };
};

/** A call the money limit cannot count: the person says yes to this one call, then the agent sends it again. */
const gateOneCall = (question: PaidApprover, tool: string): PaidGateResult => {
  if (granted.delete(tool)) {
    recordSpend({});
    return { ok: true };
  }
  if (refusedOnce.delete(tool)) return { ok: false, approval: 'refused', message: `The user did not allow this call, so ${tool} did not run and nothing was spent.` };
  if (!askingOnce) {
    askingOnce = tool;
    const asked = generation;
    void new Promise<boolean>((resolve) => resolve(question({ tool, limitsOn: true, once: true })))
      .then((allowed) => allowed === true, () => false)
      .then((allowed) => { if (asked !== generation) return; askingOnce = ''; (allowed ? granted : refusedOnce).add(tool); });
  }
  return { ok: false, approval: 'waiting', message: `Waiting for approval in the editor: a money limit is set and the price of ${tool} is not known, so the user has to allow each call. ${tool} did NOT run and nothing was spent. Ask the user to answer the dialog, then call ${tool} again.` };
};
