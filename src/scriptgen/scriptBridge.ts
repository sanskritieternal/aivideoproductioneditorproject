/**
 * Interoperability bridge between ProjectScriptDocument and the three authoring
 * surfaces: Project Hub (`storyBible.script`), ScriptFlow, and Auteur (PKG-15).
 *
 * Pure TypeScript (no React, no DOM) so workspaces and MCP tools can convert
 * and inspect script sync status without duplicating parsing logic.
 */

import { promptVersionHash } from '../services/promptCompiler.ts';
import {
  countDocumentScenes,
  extractDialogueLines,
  listDocumentSpeakers,
  parseScriptToDocument,
  serializeScriptDocument,
  type ProjectScriptDocument,
} from './scriptDocument.ts';

export type ScriptBridgeSummary = {
  versionHash: string;
  sceneCount: number;
  speakerCount: number;
  speakers: string[];
  dialogueLineCount: number;
  blockCount: number;
};

/** Computes a deterministic summary + hash for any raw or tagged screenplay text. */
export function summarizeScriptText(rawText: string, source: ProjectScriptDocument['source'] = 'manual'): ScriptBridgeSummary {
  const doc = parseScriptToDocument(rawText, { source });
  const speakers = listDocumentSpeakers(doc);
  return {
    versionHash: promptVersionHash(serializeScriptDocument(doc, { tags: false })),
    sceneCount: countDocumentScenes(doc),
    speakerCount: speakers.length,
    speakers,
    dialogueLineCount: extractDialogueLines(doc).length,
    blockCount: doc.blocks.length,
  };
}

/** Converts any authoring surface's text into canonical Project Hub tagged script text. */
export function toProjectHubScriptText(
  rawText: string,
  options: { title?: string; source?: ProjectScriptDocument['source'] } = {},
): { text: string; document: ProjectScriptDocument; summary: ScriptBridgeSummary } {
  const document = parseScriptToDocument(rawText, { title: options.title, source: options.source ?? 'manual' });
  const text = serializeScriptDocument(document, { tags: true });
  const speakers = listDocumentSpeakers(document);
  return {
    text,
    document,
    summary: {
      versionHash: promptVersionHash(serializeScriptDocument(document, { tags: false })),
      sceneCount: countDocumentScenes(document),
      speakerCount: speakers.length,
      speakers,
      dialogueLineCount: extractDialogueLines(document).length,
      blockCount: document.blocks.length,
    },
  };
}

/** Converts Project Hub or tagged script text into clean plain screenplay text for ScriptFlow / Auteur. */
export function toPlainScriptText(rawText: string): string {
  const doc = parseScriptToDocument(rawText, { source: 'project-hub' });
  return serializeScriptDocument(doc, { tags: false });
}

/** True when two script texts represent the same canonical screenplay content (ignoring tag/whitespace differences). */
export function scriptsMatchCanonically(a: string, b: string): boolean {
  return summarizeScriptText(a).versionHash === summarizeScriptText(b).versionHash;
}
