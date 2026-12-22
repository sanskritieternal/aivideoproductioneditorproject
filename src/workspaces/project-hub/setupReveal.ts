/**
 * Plan 96 follow-up: the setup chips on the Filming page jump to the matching control in the folded
 * drawer. This file holds the map from a chip to its tab and control, and the small DOM steps
 * (open the folds above a control, scroll to it, focus it). The steps take plain objects, so a
 * test can run them without a browser.
 */

export type SetupTab = 'model' | 'voice' | 'sound' | 'checks';

export interface SetupTarget {
  tab: SetupTab;
  /** data-automation-id of the control (or the box around it) to scroll to and focus. */
  target?: string;
}

/** What each setup chip opens. The Director chip is not here: it opens the Director page. */
export const SETUP_CHIP_TARGETS: Record<string, SetupTarget> = {
  model: { tab: 'model', target: 'filming.setup.model' },
  seconds: { tab: 'model', target: 'filming.setup.seconds' },
  cost: { tab: 'model', target: 'filming.setup.model' },
  resolution: { tab: 'model', target: 'filming.setup.resolution' },
  frames: { tab: 'model', target: 'filming.setup.frameMode' },
  voice: { tab: 'model', target: 'filming.setup.voiceSource' },
  characters: { tab: 'model', target: 'filming.setup.dialogueVoice' },
  memory: { tab: 'model', target: 'filming.setup.contextMemory' },
};

export const setupTargetForChip = (chipId: string): SetupTarget | null => SETUP_CHIP_TARGETS[chipId] || null;

/** The part of a DOM element these steps use. A real element fits it. */
export interface FoldNode {
  tagName?: string;
  open?: boolean;
  parentElement?: FoldNode | null;
  querySelector?: (selector: string) => FoldNode | null;
  focus?: (options?: { preventScroll?: boolean }) => void;
  scrollIntoView?: (options?: { block?: 'center' | 'nearest'; behavior?: 'auto' | 'smooth' }) => void;
  disabled?: boolean;
  setAttribute?: (name: string, value: string) => void;
  removeAttribute?: (name: string) => void;
}

/** Open every closed details element above (and including) the node. Returns how many it opened. */
export const openFoldedAncestors = (node: FoldNode | null | undefined): number => {
  let opened = 0;
  for (let current = node || null; current; current = current.parentElement || null) {
    if (String(current.tagName || '').toUpperCase() === 'DETAILS' && current.open === false) {
      current.open = true;
      opened += 1;
    }
  }
  return opened;
};

const FOCUSABLE = 'select, input, button, textarea, [tabindex]';

/** Scroll the control into view and put the keyboard on it (or on the first control inside the box). */
export const focusSetupTarget = (node: FoldNode | null | undefined): boolean => {
  if (!node) return false;
  openFoldedAncestors(node);
  node.scrollIntoView?.({ block: 'center', behavior: 'auto' });
  const tag = String(node.tagName || '').toUpperCase();
  const own = ['SELECT', 'INPUT', 'BUTTON', 'TEXTAREA'].includes(tag);
  const inner = own ? node : node.querySelector?.(FOCUSABLE) || null;
  if (inner && !inner.disabled && inner.focus) {
    inner.focus({ preventScroll: true });
  } else if (node.focus) {
    // nothing inside can take focus (a disabled or fixed setting): focus the box so the keyboard continues from here
    node.setAttribute?.('tabindex', '-1');
    node.focus({ preventScroll: true });
  }
  // a short outline tells the eye where the page jumped to; the page's own css draws it
  node.setAttribute?.('data-setup-flash', '1');
  return true;
};
