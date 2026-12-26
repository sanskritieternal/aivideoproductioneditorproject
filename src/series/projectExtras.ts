/**
 * What the Series page can read from the open project beyond `SeriesProject` (plan 108). Every part is optional: the App adds the ones
 * it can reach, and a panel that finds a part missing says so in plain words and offers a file or a typed value instead.
 */
import type { CostRate, UsageEntry } from '../types';
import type { MakePackClip, PackClip } from './packaging.ts';
import type { ProjectStageState, StageIntoProject } from './placeStage.ts';
import type { SeriesProject } from './SeriesBuilder';

export type SeriesProjectExtras = {
  /** The project's Set Design scene and score library, and a way to save the result of "Put into the open project". */
  stage?: { state: ProjectStageState; apply?: (result: StageIntoProject) => void };
  /** The usage ledger of the open project and the price list. */
  usage?: { entries: UsageEntry[]; rates: CostRate[] };
  /** The clips of the open project's timeline, and a way to replace them. */
  timeline?: {
    clips: PackClip[];
    apply: (next: PackClip[]) => void;
    /** Makes the clip for an intro or end card and puts its file into the media bin. Without it the clip has no picture. */
    make?: MakePackClip<PackClip>;
  };
  /** True when a file exists on this computer. Without it the panel cannot tell and says so. */
  fileExists?: (path: string) => Promise<boolean>;
  /**
   * The Auteur Script Studio library of the open project. `exists` says whether a script of this name is saved already (saving it again replaces it, so
   * ask first). `save` stores the text, selects it on the Auteur page and returns its id; null when it could not be stored. `open` shows the page with that script.
   */
  auteur?: {
    exists?: (name: string) => boolean;
    save: (name: string, text: string, folder?: string) => Promise<{ id: string } | null> | { id: string } | null;
    open?: (id: string) => void;
  };
};

export const extrasOf = (project: SeriesProject | undefined): SeriesProjectExtras => (project ?? {}) as SeriesProjectExtras;
