/**
 * Canonical ProjectScriptDocument model for unified script workflows (PKG-07).
 *
 * Pure TypeScript (no React, no DOM, no side effects) so Script Studio,
 * ScriptFlow, Script Cue Timeline, Project Hub, and MCP tools can convert
 * between plain/tagged screenplay text and a single structured document without
 * breaking existing workspace stores.
 */

export type ScriptBlockKind = 'scene' | 'action' | 'character' | 'dialogue' | 'parenthetical' | 'transition' | 'note';

export type ScriptDocumentBlock = {
  id: string;
  kind: ScriptBlockKind;
  text: string;
  /** Optional linked speaker name for dialogue / parenthetical blocks. */
  speaker?: string;
  /** Optional 1-based scene number assigned when parsing or normalizing. */
  sceneNumber?: number;
};

export type ProjectScriptDocument = {
  version: 1;
  title: string;
  source: 'auteur' | 'scriptflow' | 'project-hub' | 'import' | 'manual';
  blocks: ScriptDocumentBlock[];
  updatedAt: string;
};

const TAGGED_LINE_RX = /^\[(SCENE|ACTION|CHARACTER|DIALOGUE|PARENTHETICAL|TRANSITION|NOTE)\]\s*(.*)$/i;
const SLUGLINE_RX = /^(?:INT\.?|EXT\.?|INT\/EXT\.?|EXT\/INT\.?|I\/E\.?|E\/I\.?)(?=\s|$)/i;
const TRANSITION_RX = /^[A-Z0-9\s]+TO:$/;
const PARENTHETICAL_RX = /^\([^)]*\)$/;
const CHARACTER_RX = /^[A-Z][A-Z0-9 .'\-()]{0,32}$/;

const slugId = (index: number, kind: ScriptBlockKind) => `blk-${kind}-${index + 1}`;

/**
 * Parses plain or `[TAG]`-prefixed screenplay text into a normalized
 * `ProjectScriptDocument` with scene numbers and speaker attribution.
 */
export function parseScriptToDocument(
  rawText: string,
  options: { title?: string; source?: ProjectScriptDocument['source']; updatedAt?: string } = {},
): ProjectScriptDocument {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: ScriptDocumentBlock[] = [];
  let sceneNumber = 0;
  let currentSpeaker: string | undefined;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      currentSpeaker = undefined;
      continue;
    }

    const tagged = TAGGED_LINE_RX.exec(trimmed);
    if (tagged) {
      const kind = tagged[1].toLowerCase() as ScriptBlockKind;
      const text = tagged[2].trim();
      if (!text) continue;
      if (kind === 'scene') {
        sceneNumber += 1;
        currentSpeaker = undefined;
        blocks.push({ id: slugId(blocks.length, kind), kind, text, sceneNumber });
      } else if (kind === 'character') {
        currentSpeaker = text;
        blocks.push({ id: slugId(blocks.length, kind), kind, text, sceneNumber: sceneNumber || undefined });
      } else if (kind === 'dialogue' || kind === 'parenthetical') {
        blocks.push({
          id: slugId(blocks.length, kind),
          kind,
          text,
          speaker: currentSpeaker,
          sceneNumber: sceneNumber || undefined,
        });
      } else {
        if (kind === 'action' || kind === 'transition') currentSpeaker = undefined;
        blocks.push({ id: slugId(blocks.length, kind), kind, text, sceneNumber: sceneNumber || undefined });
      }
      continue;
    }

    if (SLUGLINE_RX.test(trimmed)) {
      sceneNumber += 1;
      currentSpeaker = undefined;
      blocks.push({ id: slugId(blocks.length, 'scene'), kind: 'scene', text: trimmed, sceneNumber });
    } else if (TRANSITION_RX.test(trimmed)) {
      currentSpeaker = undefined;
      blocks.push({ id: slugId(blocks.length, 'transition'), kind: 'transition', text: trimmed, sceneNumber: sceneNumber || undefined });
    } else if (currentSpeaker && PARENTHETICAL_RX.test(trimmed)) {
      blocks.push({ id: slugId(blocks.length, 'parenthetical'), kind: 'parenthetical', text: trimmed, speaker: currentSpeaker, sceneNumber: sceneNumber || undefined });
    } else if (!currentSpeaker && CHARACTER_RX.test(trimmed) && !trimmed.endsWith('.') && !trimmed.endsWith('!') && !trimmed.endsWith('?')) {
      currentSpeaker = trimmed;
      blocks.push({ id: slugId(blocks.length, 'character'), kind: 'character', text: trimmed, sceneNumber: sceneNumber || undefined });
    } else if (currentSpeaker) {
      blocks.push({ id: slugId(blocks.length, 'dialogue'), kind: 'dialogue', text: trimmed, speaker: currentSpeaker, sceneNumber: sceneNumber || undefined });
    } else {
      blocks.push({ id: slugId(blocks.length, 'action'), kind: 'action', text: trimmed, sceneNumber: sceneNumber || undefined });
    }
  }

  return {
    version: 1,
    title: options.title?.trim() || 'Untitled Script',
    source: options.source ?? 'manual',
    blocks,
    updatedAt: options.updatedAt ?? new Date().toISOString(),
  };
}

/**
 * Serializes a `ProjectScriptDocument` back to tagged (`[SCENE] ...`) or plain
 * screenplay text suitable for ScriptFlow, Project Hub, or export.
 */
export function serializeScriptDocument(doc: ProjectScriptDocument, options: { tags?: boolean } = {}): string {
  const tags = Boolean(options.tags);
  const lines: string[] = [];
  for (let i = 0; i < doc.blocks.length; i += 1) {
    const block = doc.blocks[i];
    const prev = doc.blocks[i - 1];
    if (i > 0 && (block.kind === 'scene' || block.kind === 'character' || block.kind === 'transition' || (block.kind === 'action' && prev?.kind !== 'action'))) {
      lines.push('');
    }
    if (tags) {
      lines.push(`[${block.kind.toUpperCase()}] ${block.text}`);
    } else {
      lines.push(block.text);
    }
  }
  return lines.join('\n').trim();
}

export const countDocumentScenes = (doc: ProjectScriptDocument): number =>
  doc.blocks.filter((block) => block.kind === 'scene').length;

export const listDocumentSpeakers = (doc: ProjectScriptDocument): string[] => {
  const seen = new Set<string>();
  for (const block of doc.blocks) {
    if (block.kind === 'character') seen.add(block.text);
    else if (block.speaker) seen.add(block.speaker);
  }
  return [...seen];
};

export const extractDialogueLines = (doc: ProjectScriptDocument): Array<{ speaker: string; text: string; sceneNumber?: number }> =>
  doc.blocks
    .filter((block) => block.kind === 'dialogue' && block.speaker)
    .map((block) => ({ speaker: block.speaker!, text: block.text, sceneNumber: block.sceneNumber }));
