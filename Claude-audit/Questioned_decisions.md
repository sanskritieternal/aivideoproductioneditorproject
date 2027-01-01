# Decisions I question

These are **not bugs**. They are choices you made, or standing designs, that I think cost you more than you may expect. Nothing here should change without your yes.

- "Read" means checked in code. Nothing here was checked with a real provider key.
- "One reader only" means no second check yet.
- Finding details are in [data/backlog.json](data/backlog.json) and the [modules](modules/) folder.

## Short list

| # | Topic | How much it matters | The choice |
|---|---|---|---|
| 1 | "Limit spending" switch | High: money | Should the app use its own prices? |
| 2 | Web studio keeps selling | High, if anyone can pay today | Turn payments off, or fix them |
| 3 | 8K upscale closed without live checks | Medium: money | Allow one small paid test per model |
| 4 | Old Set Design kept as "Classic" | Medium: lost work | Fold it into the new tabs? |
| 5 | Agents limited to approved folders | Medium: safety | Change the promise, or the limit |
| 6 | Veo gets no cast pictures | Medium: wrong face | Fix the text line, or offer another route |
| 7 | Undo per gesture left out (O-201) | Medium: lost undo steps | Say yes to one step per drag |
| 8 | Scene Tools pages kept apart | Low to medium: hand copying | Keep apart, but add links? |
| 9 | No studio names, yet three looks name one | Low | Which rule wins for prompts? |

## 1. "Limit spending": off is unlimited, on shows an amount

**Decision.** A simple switch ([plan 100](../future-improvements/100-project-setup-page.md), line 14, 2026-12-19). An Autonomous run stays inside the limit (same plan, line 24).

**What worries me.** The switch looks like a promise. The limit only counts a paid step if you typed a price for that model in a batch menu. Without a price, the step counts as zero and no message says so.

**Evidence (facts).**

- F-0010 (P0, confirmed, tested): with a limit of 25 and no typed price, 500 of 500 paid steps were allowed.
- F-0006 (P0, confirmed): a season run can pass its limit inside one episode when Pause is "Never".
- F-0087 (confirmed) and F-0088 (partly right): the Autonomous run and most Concept pictures are not counted properly. These also break your "stays inside the limit" decision.
- F-0037 (confirmed) and F-0086 (partly right): agent tools can spend outside the limit.
- The Setup page already estimates cost from the editor's own price list (`src/workspaces/project-hub/SetupPhase.tsx:640`, read). The guard does not use that list (F-0010).

**Also.** A "chain clips" shot can make up to 12 paid clips (`src/services/longShotChain.ts:7`, read).

**Your choice.**

- **A (my proposal).** Keep the switch. Use the app's price list. Stop and ask when a price is unknown.
- **B.** Keep typed prices only. Show clearly "limit not active for this model".

The Setup page already says how many clips a long shot will cost (`src/workspaces/project-hub/SetupPhase.tsx:494`, read). Either way, I suggest showing that number and the price again where the filming starts. The bugs need fixing whichever you pick (WP-14 to WP-16 in [report 11](11_Work_packages.md)).

## 2. Web studio keeps selling the trial, licence and credits

**Decision.** Keep selling as it is, apart from the free desktop app (`tracker/APP.md:188`, 2026-12-02).

**What worries me.** A customer could pay and not get what they paid for.

**Evidence.** All **one reader only**, read in code, never run. See [SYS_HOSTED](modules/SYS_HOSTED.md).

- F-0658: a bought credit pack is not added to the balance.
- F-0661: usage is probably never taken off the balance.
- F-0659: a failed payment event is never retried.
- F-0657: a later purchase can remove a paid lifetime licence.
- F-0656, F-0662: possible ways to get credits you did not pay for.
- F-0654: hosted customers pay credits but still need their own provider keys.

These are rated P3 only because the audit **assumed** the portal is not in use. I do not know if that is true.

**Your choice.** Can anyone pay today?

- **Yes.** Turn the payment buttons off now, or have these checked and fixed first.
- **No.** Leave it, and record that it is not ready to sell.

## 3. 8K only by Upscale, and live checks closed

**Decision.** 8K is made on the Upscale page, not at generation (`tracker/APP.md:526`, 2026-12-08). Live-check rows for resolution were closed although some checks never ran, such as Bria Video (`tracker/OWNER_TODO.md:57`, O-50, 2026-12-09). The plan is that a real failure gets a new row (same file, line 129).

**What worries me.** I do not question the Upscale route. I question trusting it untested. A failure here may not look like one: you pay, get a stretched picture, and see no message.

**Evidence.**

- F-0100 (confirmed, tested with stand-ins): the size you ask for does not seem to reach three picture models. The app then stretches the result to the target size. Not proven with a real call.
- F-0101 and F-0103 (confirmed): a paid upscale can be thrown away after a later failure or a Cancel.

**Your choice.** Allow one small paid test per upscale model and compare the returned size with the size asked for (my proposal). Or leave it, and do not rely on 8K.

## 4. The old Set Design stays in full as "Classic"

**Recorded in.** A code comment only (`src/workspaces/SetDesignWorkspace.tsx:3262-3266`, read). I found no entry for it in your decision list.

**What worries me.** Both pages edit the same set. Classic writes past the undo history that the new tabs use.

**Evidence.**

- F-0007 (P0, confirmed): after a model import or camera recording in Classic, leaving the tab makes every save fail.
- F-0368 (confirmed): one Ctrl+Z can remove all Classic work at once.
- F-0371 (confirmed): the AI Director can overwrite edits made while it was thinking.
- F-0369 (confirmed): it can start paid 3D generation without saying so.

**Your choice.**

- **A (my proposal).** Fix F-0007 first. Then move what only Classic has into the new tabs (AI blockout, World Labs, AI Director, sky settings, HDRI file, render presets, camera-move video), and retire Classic.
- **B.** Keep Classic, and fix its saving and undo where it stands.

## 5. Agents read and write only inside approved folders

**Decision.** `tracker/OWNER_TODO.md:56` (O-53). The desktop check in that row is still open.

**What worries me.** The rule sounds stronger than it is.

**Evidence (read, no finding id, no real agent run).**

- The folder check covers the start folder and file requests that go through the editor (`electron/local-agents.js:313-314`, `425-428`).
- In "Allow without asking" the app approves permission requests itself (`electron/local-agents.js:289-292`).
- The panel says "Agents may only work inside an approved folder" (`src/components/AgentSafetyPanel.tsx:81`).

**Inference.** An agent's own file and command tools are held back only by its permission questions. In "Allow" mode, I expect nothing keeps them inside the folders.

Related: F-0465 (confirmed) says opening some pages moves the agent's approved folder to another project. That one is a bug.

**Your choice.** Say the limit plainly on the panel and in the "Allow" question (small, my proposal). Or enforce it for all agent tools, which may not be possible for outside agents.

## 6. Veo keeps the start frame and gets only a "Looks to keep" line

**Decision.** `tracker/APP.md:903` (APP-1099, 2026-12-26).

**What worries me.** If a person is not in the start frame, that line is all that holds their look. It is written only for projects with a style lock (`useShotVideoGeneration.ts:572-577`, read).

**Evidence.** F-0410 (confirmed, tested): when one name is part of another, such as Ann and Anna, the line can describe the wrong person or place.

**Your choice.** Keep the decision and fix the name matching (my proposal). Or also let the app suggest a model that takes cast pictures when someone is missing from the start frame.

## 7. One undo step per gesture was left for later

**Decision.** Only the track move was taken from upstream. The rest waits for you ([plan 80](../future-improvements/80-upstream-timeline-track-move.md); O-201, still open).

**What worries me.** Undo keeps 100 steps. One long drag can fill all of them.

**Evidence.** F-0049 (confirmed, tested on the history function): one drag on a Color wheel pushes earlier cuts and moves out of undo. That other controls, such as Effect Controls, do the same is one reader's inference.

**Your choice.** Say yes to "one drag is one undo step" (my proposal). This does not need multi-select, which you can decide separately.

## 8. Cue Timeline and Auteur Script Studio stay as separate pages

**Decision.** Separate pages in their own files, to protect later merges ([plan 101](../future-improvements/101-taruma-tools-gap-analysis.md), line 22; for Auteur Script Studio, [plan 102](../future-improvements/102-taruma-full-parity-plan.md), line 9; 2026-12-22).

**What worries me.** Separate has also become cut off. I do **not** propose merging the pages.

**Evidence.**

- F-0126 (**one reader only**): Auteur Script Studio does nothing with the project's script and shots. You copy text by hand both ways.
- Cue Timeline receives the script and shots, and can make Requests (`ScriptCueTimelineWorkspace.tsx:46`, read). One reader found no other hand-over.

**Your choice.** Add small buttons that keep the files apart: take in the project's script, make shots from beats, send cues to the Timeline as markers (my proposal). Or leave them as separate tools.

## 9. Two rules about studio and artist names

**Decisions.** Looks and look prompts never name a studio or artist ([plan 25](../future-improvements/25-more-looks.md), line 12). Studio and film names are allowed in some product files by exact path (`tracker/APP.md:312`).

**What worries me.** Three look prompts name Aardman, Warhol and Norman Rockwell (`src/data/styleData.ts:221, 239, 251`, read; F-0626, one reader only). These words go into paid prompts.

**A correction to the first reading.** The release check does not miss them because of the path exception. `styleData.ts` is not on that list. Those three names are simply not among the names the check looks for (`scripts/check-public-release.mjs`, read).

**Your choice.** Reword the three prompts and add a name test for look prompts (my proposal). Or allow these names and change the plan 25 rule.

## Raised by readers, not kept here

| Point | Why it is not a questioned decision |
|---|---|
| No AAF export | The decision holds. The real fault is that "XML for Premiere" writes a file Premiere cannot open (F-0202, confirmed). That is a bug. |
| Shot numbers can change while file names use them | I found no decision of yours. It is a serious bug (F-0014, P0): fix it, do not debate it. |
| Concept cards have Stop but no Hold | The choice is fine. Stop not working on character cards is a bug (F-0055). |
