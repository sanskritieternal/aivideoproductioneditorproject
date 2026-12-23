/**
 * Auteur Script Studio — data model for the "Auteur Script" plain-text grammar.
 *
 * This is a brand-new page living entirely in its own folder (`src/auteurScript/`), following the
 * convention already used by Script Cue Timeline, Choreography Sketchbook and Shot & Take Manager:
 * zero imports from any other page's code, so a future upstream merge never touches this one.
 *
 * The grammar (native, simplified re-implementation, inspired by the reference app "ScriptFlow" —
 * no code or exact grammar copied from it):
 *
 * - Macro-Blocks: a line that is exactly `[WORD]` or `[WORD WORD2]` (letters/spaces only inside the
 *   brackets) starts a named section — [INTENT], [LOGIC], [AESTHETIC], [OPENING], [EXECUTION],
 *   [CONTINUITY PROTOCOL], [PROP], or any other bracketed name (kept as a CUSTOM block). Everything
 *   up to the next such line (or end of text) is that block's body.
 * - Inside [EXECUTION] only, the body is further broken into Macro-States (S1, S2, S3, ... in the
 *   order they appear) and, within each, Sub-States: lines starting with `->`, an indented
 *   continuation ("beat") of the same macro-state.
 * - A macro-state line (its first line, or any `->` sub-state line) can carry inline tags:
 *   [CAM 01] (a camera slot reference), `Name says (tone) {the line}` (dialogue), `<sound>` (a
 *   foley/sfx cue), `(music cue)` (a music cue not attached to a speaker) and either the full-width
 *   bracket on-screen-text marker or its ASCII fallback `[[on-screen: ...]]`.
 */

import type { ChangeProposal } from './changeCards.ts';
import type { CustomRecipe, RecipePart } from './customRecipes.ts';

export type MacroBlockKind =
  | 'INTENT'
  | 'LOGIC'
  | 'AESTHETIC'
  | 'OPENING'
  | 'EXECUTION'
  | 'CONTINUITY_PROTOCOL'
  | 'PROP'
  | 'CUSTOM';

export interface MacroBlock {
  kind: MacroBlockKind;
  /** Set when kind is 'CUSTOM': the literal text that was inside the brackets. */
  customName?: string;
  bodyText: string;
  /** Character offsets into the whole script text. */
  startIndex: number;
  endIndex: number;
}

export interface InlineTag {
  kind: 'camera' | 'dialogue' | 'foley' | 'music' | 'onScreenText';
  /** The exact matched substring this tag was parsed from. */
  raw: string;
  /** For kind 'camera', e.g. "01". */
  cameraSlot?: string;
  speaker?: string;
  tone?: string;
  text?: string;
}

export interface SubState {
  rawLine: string;
  tags: InlineTag[];
  /** 1-based line number in the whole script text. */
  lineNumber: number;
}

export interface MacroState {
  /** 1-based; S1 = 1. */
  index: number;
  firstLine: SubState;
  /** The "->" lines, NOT including firstLine. */
  subStates: SubState[];
  startIndex: number;
  endIndex: number;
}

export interface AuteurParseError {
  line: number;
  message: string;
}

export interface AuteurParsedScript {
  blocks: MacroBlock[];
  /** Only the macro-states found inside an [EXECUTION] block. */
  executionStates: MacroState[];
  errors: AuteurParseError[];
}

export interface AuteurSavedDocument {
  id: string;
  name: string;
  scriptText: string;
  updatedAt: string;
  folder?: string;
  tags?: string[];
}

export interface AuteurSnapshot {
  id: string;
  scriptText: string;
  createdAt: string;
  label?: string;
  kind: 'auto' | 'manual' | 'pre-restore';
  /** The branch the text belongs to; absent = Main. */
  branchName?: string;
}

/** A named version of the script. The text of the open branch is `AuteurScriptState.scriptText`. */
export interface AuteurBranch {
  id: string;
  name: string;
  scriptText: string;
  updatedAt: string;
}

export type EvalCellStatus = 'done' | 'partly' | 'missing' | 'unchecked';

/** One thing the script asks for, in one beat, and whether the clip does it. */
export interface EvalCell {
  beat: number;
  track: RecipePart;
  wanted: string;
  status: EvalCellStatus;
  note?: string;
  atSec?: number;
  /** A person set this result. */
  byHand?: boolean;
}

export interface EvalRun {
  id: string;
  createdAt: string;
  clipName: string;
  model: string;
  branchName?: string;
  cells: EvalCell[];
  mainProblem?: string;
}

export interface AuteurScriptState {
  scriptText: string;
  savedDocuments?: AuteurSavedDocument[];
  snapshots?: AuteurSnapshot[];
  /** Change cards that wait for a yes or no. */
  proposal?: ChangeProposal;
  /** Export recipes the user made. */
  recipes?: CustomRecipe[];
  /** Checks of clips against the script, newest first. */
  evalRuns?: EvalRun[];
  /** Absent until the first branch is made. */
  branches?: AuteurBranch[];
  activeBranchId?: string;
}

/**
 * The shipped example script. Short, fully parseable (zero errors — see grammarParser.test.ts),
 * and demonstrates: an [INTENT] block, an [AESTHETIC] block, an [EXECUTION] block with three
 * macro-states, a [CAM 01] tag, a dialogue line and a <sound> foley tag.
 */
const SHIPPED_EXAMPLE_SCRIPT = `[INTENT]
A lonely lighthouse keeper discovers a message in a bottle on a stormy night.

[AESTHETIC]
Cold blue moonlight, heavy rain, handheld camera for a sense of unease.

[EXECUTION]
S1 [CAM 01] Mara climbs the lighthouse stairs, lantern swaying. <wind howling>
-> She pauses at a landing, listening to the storm.

S2 Mara says (urgent) {Someone's out there, I know it.}
-> She presses her hand against the cold glass.

S3 [CAM 01] The beam sweeps the water and catches a floating bottle. (distant foghorn)
-> Mara's eyes widen as she spots it.
`;

export const EMPTY_AUTEUR_SCRIPT_STATE: AuteurScriptState = {
  scriptText: SHIPPED_EXAMPLE_SCRIPT,
  savedDocuments: [],
  snapshots: [],
};
