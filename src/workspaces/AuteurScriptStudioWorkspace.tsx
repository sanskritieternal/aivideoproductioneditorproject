import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActionBar } from '../components/calm/CalmParts';
import type { ShotPrompt } from '../types.ts';
import {
  EMPTY_AUTEUR_SCRIPT_STATE,
  type AuteurScriptState,
  type InlineTag,
  type MacroBlock,
  type MacroState,
} from '../auteurScript/types.ts';
import { parseAuteurScript } from '../auteurScript/grammarParser.ts';
import { lintAuteurScript, type LintIssue } from '../auteurScript/linter.ts';
import { auditAuteurScript, type AuditFinding } from '../auteurScript/audit.ts';
import {
  proposeScriptDraft,
  proposeScriptPatch,
  reviewScriptIssues,
  type ReviewSuggestion,
} from '../auteurScript/aiCoWriter.ts';
import {
  diffSnapshots,
  listSnapshots,
  restoreSnapshot,
  takeSnapshot,
  type SnapshotDiffSummary,
  type SnapshotListEntry,
} from '../auteurScript/versionHistory.ts';
import {
  deleteDocument,
  getDocumentText,
  listDocuments,
  saveDocument,
  searchDocuments,
  type SavedDocumentSummary,
} from '../auteurScript/scriptLibrary.ts';
import { exportAuteurScript, type ExportRecipe } from '../auteurScript/exportRecipes.ts';
import { evaluateClipAgainstScript, type EvalResult, type EvalScorecard } from '../auteurScript/evalReview.ts';
import { askStructuredJson, reviewShotVideoWithGemini } from '../services/geminiService';
import { getPipelineTextAvailability } from '../services/pipelineTextService.ts';
import { triggerDownload } from '../utils/helpers.ts';

/**
 * Auteur Script Studio — a text-first screenwriting page for the "Auteur Script" plain-text
 * grammar (macro-blocks, macro-states, inline tags; see `src/auteurScript/types.ts`). Six views
 * (Live / Graph / Timeline / Source / Export / Eval), a Library panel, a Version History panel and
 * an AI co-writing panel in the Source view. Entirely self-contained: every real rule lives in
 * `src/auteurScript/*`; this file is UI only.
 *
 * Editing model: the Staging side of the Live view is READ-ONLY, with an "Edit in Source" hint.
 * Full free-text editing happens only in the Source view's single textarea. This was the safer of
 * the two options offered — re-serializing per-block edits back into one `scriptText` while leaving
 * the EXECUTION block byte-for-byte unchanged is easy to get subtly wrong (block ordering, blank
 * lines, trailing whitespace); a single textarea bound straight to `scriptText` cannot drift.
 */

interface AuteurScriptStudioWorkspaceProps {
  state: AuteurScriptState;
  onChange: (next: AuteurScriptState) => void;
  shotPrompts: ShotPrompt[];
  storyBibleScript: string;
}

type ViewTab = 'live' | 'graph' | 'timeline' | 'source' | 'export' | 'eval';

const VIEW_TABS: { id: ViewTab; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'graph', label: 'Graph' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'source', label: 'Source' },
  { id: 'export', label: 'Export' },
  { id: 'eval', label: 'Eval' },
];

// Hand-picked dark shades (not the app's own accent/success/danger tokens, which are too light
// against white badge text for WCAG AA contrast at this badge size): each gives at least a 7:1
// contrast ratio against white.
const TAG_COLORS: Record<InlineTag['kind'], string> = {
  camera: '#3730a3',
  dialogue: '#065f46',
  foley: '#92400e',
  music: '#6b21a8',
  onScreenText: '#991b1b',
};

const TAG_LABELS: Record<InlineTag['kind'], string> = {
  camera: 'CAM',
  dialogue: 'VOICE',
  foley: 'SFX',
  music: 'MUSIC',
  onScreenText: 'TEXT',
};

const BLOCK_LABELS: Record<MacroBlock['kind'], string> = {
  INTENT: 'Intent',
  LOGIC: 'Logic',
  AESTHETIC: 'Aesthetic',
  OPENING: 'Opening',
  EXECUTION: 'Execution',
  CONTINUITY_PROTOCOL: 'Continuity Protocol',
  PROP: 'Prop',
  CUSTOM: 'Custom',
};

const boxStyle: React.CSSProperties = {
  borderRadius: 'var(--radius-md)',
  border: '1px solid var(--apple-hairline)',
  background: 'var(--app-card, transparent)',
  color: 'var(--app-text)',
  padding: '0.6rem',
};

const monoTextareaStyle: React.CSSProperties = {
  width: '100%',
  fontFamily: 'var(--font-mono, monospace)',
  fontSize: '0.85rem',
  padding: '0.6rem',
  borderRadius: 'var(--radius-md)',
  border: '1px solid var(--apple-hairline)',
  background: 'var(--app-card, transparent)',
  color: 'var(--app-text)',
  resize: 'vertical',
};

const TagBadge: React.FC<{ tag: InlineTag }> = ({ tag }) => (
  <span
    title={tag.raw}
    style={{
      display: 'inline-block',
      fontSize: '0.68rem',
      fontWeight: 700,
      padding: '0.1rem 0.4rem',
      borderRadius: '999px',
      marginRight: '0.3rem',
      marginBottom: '0.2rem',
      color: '#fff',
      background: TAG_COLORS[tag.kind],
    }}
  >
    {TAG_LABELS[tag.kind]}
    {tag.kind === 'camera' && tag.cameraSlot ? ` ${tag.cameraSlot}` : ''}
    {tag.text ? `: ${tag.text.length > 24 ? `${tag.text.slice(0, 24)}…` : tag.text}` : ''}
  </span>
);

const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
};

// ---- Live view ----------------------------------------------------------------------------------------------------------------

const StagingPanel: React.FC<{ blocks: MacroBlock[]; onEditInSource: () => void }> = ({ blocks, onEditInSource }) => {
  const stagingBlocks = blocks.filter((b) => b.kind !== 'EXECUTION');
  return (
    <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <label style={{ fontWeight: 600 }}>Staging</label>
        <button type="button" className="app-button" onClick={onEditInSource}>Edit in Source</button>
      </div>
      {stagingBlocks.length === 0 ? (
        <p>No non-Execution blocks yet. Write one in Source, e.g. <code>[INTENT]</code>.</p>
      ) : stagingBlocks.map((block, i) => (
        <div key={`${block.kind}-${block.startIndex}-${i}`} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          <span style={{ fontWeight: 600, fontSize: '0.8rem' }}>
            [{block.kind === 'CUSTOM' ? (block.customName || '?') : BLOCK_LABELS[block.kind]}]
          </span>
          <textarea
            readOnly
            value={block.bodyText}
            rows={3}
            aria-label={`${block.kind === 'CUSTOM' ? (block.customName || 'Custom') : BLOCK_LABELS[block.kind]} block text`}
            style={{ ...monoTextareaStyle, resize: 'none' }}
          />
        </div>
      ))}
    </div>
  );
};

const ExecutionPanel: React.FC<{ states: MacroState[] }> = ({ states }) => (
  <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
    <label style={{ fontWeight: 600 }}>Execution</label>
    {states.length === 0 ? (
      <p>No macro-states yet. Write an <code>[EXECUTION]</code> block with lines like <code>S1 ...</code> in Source.</p>
    ) : states.map((state) => (
      <div key={state.index} style={{ ...boxStyle }}>
        <div style={{ fontWeight: 600, marginBottom: '0.2rem' }}>S{state.index}</div>
        <div>{state.firstLine.rawLine}</div>
        <div>{state.firstLine.tags.map((tag, i) => <TagBadge key={i} tag={tag} />)}</div>
        {state.subStates.map((sub, i) => (
          <div key={i} style={{ marginTop: '0.3rem', paddingLeft: '0.8rem', borderLeft: '2px solid var(--apple-hairline)' }}>
            <div>-&gt; {sub.rawLine}</div>
            <div>{sub.tags.map((tag, j) => <TagBadge key={j} tag={tag} />)}</div>
          </div>
        ))}
      </div>
    ))}
  </div>
);

// ---- Graph view -----------------------------------------------------------------------------------------------------------------

const GraphView: React.FC<{ states: MacroState[] }> = ({ states }) => {
  if (states.length === 0) return <p>No macro-states to graph yet.</p>;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.25rem', flexWrap: 'wrap', overflowX: 'auto', padding: '0.5rem 0' }}>
      {states.map((state, i) => {
        const cameraTags = [state.firstLine, ...state.subStates]
          .flatMap((line) => line.tags)
          .filter((tag) => tag.kind === 'camera');
        const uniqueSlots = Array.from(new Set(cameraTags.map((tag) => tag.cameraSlot || tag.raw)));
        return (
          <React.Fragment key={state.index}>
            <div style={{ ...boxStyle, minWidth: '150px', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              <div style={{ fontWeight: 700 }}>S{state.index}</div>
              <div style={{ fontSize: '0.78rem' }}>{state.firstLine.rawLine.slice(0, 60)}</div>
              <div>
                {uniqueSlots.length === 0 ? (
                  <span style={{ fontSize: '0.7rem', color: 'var(--app-text-muted, inherit)' }}>No camera cue</span>
                ) : uniqueSlots.map((slot) => (
                  <span key={slot} style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.1rem 0.4rem', borderRadius: '999px', marginRight: '0.25rem', color: '#fff', background: TAG_COLORS.camera }}>
                    CAM {slot}
                  </span>
                ))}
              </div>
            </div>
            {i < states.length - 1 ? <div style={{ alignSelf: 'center', fontSize: '1.2rem', padding: '0 0.1rem' }}>→</div> : null}
          </React.Fragment>
        );
      })}
    </div>
  );
};

// ---- Timeline view ----------------------------------------------------------------------------------------------------------------

type SegmentKind = 'dialogue' | 'camera' | 'foley' | 'music' | 'plain';

const SEGMENT_COLORS: Record<SegmentKind, string> = {
  dialogue: TAG_COLORS.dialogue,
  camera: TAG_COLORS.camera,
  foley: TAG_COLORS.foley,
  music: TAG_COLORS.music,
  plain: 'var(--apple-hairline)',
};

const segmentKindOf = (state: MacroState): SegmentKind => {
  const tags = [state.firstLine, ...state.subStates].flatMap((line) => line.tags);
  if (tags.some((t) => t.kind === 'dialogue')) return 'dialogue';
  if (tags.some((t) => t.kind === 'camera')) return 'camera';
  if (tags.some((t) => t.kind === 'foley')) return 'foley';
  if (tags.some((t) => t.kind === 'music')) return 'music';
  return 'plain';
};

const TimelineView: React.FC<{ states: MacroState[] }> = ({ states }) => {
  if (states.length === 0) return <p>No macro-states to lay out yet.</p>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div style={{ display: 'flex', gap: '1rem', fontSize: '0.78rem', flexWrap: 'wrap' }}>
        {(Object.keys(SEGMENT_COLORS) as SegmentKind[]).map((kind) => (
          <span key={kind} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: SEGMENT_COLORS[kind], display: 'inline-block' }} />
            {kind === 'plain' ? 'No tag' : kind}
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', width: '100%', height: '48px', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--apple-hairline)' }}>
        {states.map((state) => {
          const weight = Math.max(1, state.subStates.length + 1);
          const kind = segmentKindOf(state);
          return (
            <div
              key={state.index}
              title={`S${state.index}: ${state.firstLine.rawLine}`}
              style={{
                flex: `${weight} 1 0`,
                background: SEGMENT_COLORS[kind],
                opacity: kind === 'plain' ? 0.5 : 0.85,
                borderRight: '1px solid var(--app-card, #0003)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: '0.72rem',
                fontWeight: 700,
                overflow: 'hidden',
              }}
            >
              S{state.index}
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', fontSize: '0.72rem', gap: '0.5rem', flexWrap: 'wrap' }}>
        {states.map((state) => (
          <span key={state.index} style={{ color: 'var(--app-text-muted, inherit)' }}>
            S{state.index}: {state.firstLine.rawLine.slice(0, 40)}{state.firstLine.rawLine.length > 40 ? '…' : ''}
          </span>
        ))}
      </div>
    </div>
  );
};

// ---- Library panel ----------------------------------------------------------------------------------------------------------------

const LibraryPanel: React.FC<{
  state: AuteurScriptState;
  onChange: (next: AuteurScriptState) => void;
  onClose: () => void;
}> = ({ state, onChange, onClose }) => {
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [folder, setFolder] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [pendingLoadId, setPendingLoadId] = useState<string | null>(null);

  const results: SavedDocumentSummary[] = useMemo(
    () => query.trim() ? searchDocuments(state, query).map(({ id, name: n, updatedAt, folder: f, tags }) => ({ id, name: n, updatedAt, ...(f ? { folder: f } : {}), ...(tags?.length ? { tags } : {}) })) : listDocuments(state),
    [state, query],
  );

  const handleSave = () => {
    if (!name.trim()) return;
    const tags = tagsText.split(',').map((t) => t.trim()).filter(Boolean);
    onChange(saveDocument(state, name.trim(), state.scriptText, folder.trim() || undefined, tags.length ? tags : undefined));
    setName('');
    setFolder('');
    setTagsText('');
  };

  const confirmLoad = () => {
    if (pendingLoadId) {
      const text = getDocumentText(state, pendingLoadId);
      if (text !== null) onChange(takeSnapshot({ ...state, scriptText: text }, 'pre-restore'));
    }
    setPendingLoadId(null);
  };

  return (
    <div role="dialog" aria-label="Library" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 50, padding: '2rem' }}>
      <div style={{ ...boxStyle, width: '100%', maxWidth: '640px', maxHeight: '85vh', overflow: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Library</h2>
          <button type="button" className="app-button" onClick={onClose}>Close</button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input type="text" className="app-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this script" style={{ flex: '1 1 160px' }} />
          <input type="text" className="app-input" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="Folder (optional)" style={{ flex: '1 1 120px' }} />
          <input type="text" className="app-input" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="Tags, comma separated" style={{ flex: '1 1 160px' }} />
          <button type="button" className="app-button app-primary" onClick={handleSave} disabled={!name.trim()}>Save current as…</button>
        </div>

        <input type="text" className="app-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or tag" />

        {pendingLoadId ? (
          <div style={{ ...boxStyle }}>
            <p style={{ margin: '0 0 0.5rem 0' }}>Replace your current script with this saved one? A snapshot of the current script is kept, but the editor will show the loaded one.</p>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="app-button app-primary" onClick={confirmLoad}>Replace script</button>
              <button type="button" className="app-button" onClick={() => setPendingLoadId(null)}>Cancel</button>
            </div>
          </div>
        ) : null}

        {results.length === 0 ? (
          <p>No saved scripts yet.</p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {results.map((doc) => (
              <li key={doc.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 600 }}>{doc.name}</span>
                {doc.folder ? <span style={{ fontSize: '0.75rem', color: 'var(--app-text-muted, inherit)' }}>({doc.folder})</span> : null}
                {doc.tags?.length ? <span style={{ fontSize: '0.72rem' }}>{doc.tags.join(', ')}</span> : null}
                <span style={{ fontSize: '0.72rem', color: 'var(--app-text-muted, inherit)' }}>{formatDateTime(doc.updatedAt)}</span>
                <button type="button" className="app-button" onClick={() => setPendingLoadId(doc.id)}>Load</button>
                <button type="button" className="app-button" onClick={() => onChange(deleteDocument(state, doc.id))}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

// ---- Version History panel ----------------------------------------------------------------------------------------------------------------

const VersionHistoryPanel: React.FC<{
  state: AuteurScriptState;
  onChange: (next: AuteurScriptState) => void;
  onClose: () => void;
}> = ({ state, onChange, onClose }) => {
  const entries: SnapshotListEntry[] = useMemo(() => listSnapshots(state), [state]);
  const [diffFor, setDiffFor] = useState<string | null>(null);
  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null);
  const [milestoneLabel, setMilestoneLabel] = useState('');

  const diffOf = (id: string): SnapshotDiffSummary | null => {
    const found = (state.snapshots ?? []).find((s) => s.id === id);
    return found ? diffSnapshots(state.scriptText, found.scriptText) : null;
  };

  const confirmRestore = () => {
    if (pendingRestoreId) onChange(restoreSnapshot(state, pendingRestoreId));
    setPendingRestoreId(null);
  };

  return (
    <div role="dialog" aria-label="Version History" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 50, padding: '2rem' }}>
      <div style={{ ...boxStyle, width: '100%', maxWidth: '640px', maxHeight: '85vh', overflow: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Version History</h2>
          <button type="button" className="app-button" onClick={onClose}>Close</button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input type="text" className="app-input" value={milestoneLabel} onChange={(e) => setMilestoneLabel(e.target.value)} placeholder="Milestone label (optional)" style={{ flex: '1 1 auto' }} />
          <button
            type="button"
            className="app-button app-primary"
            onClick={() => { onChange(takeSnapshot(state, 'manual', milestoneLabel.trim() || undefined)); setMilestoneLabel(''); }}
          >
            Save a milestone
          </button>
        </div>

        {pendingRestoreId ? (
          <div style={{ ...boxStyle }}>
            <p style={{ margin: '0 0 0.5rem 0' }}>Restore this snapshot? Your current script is saved as a "pre-restore" snapshot first, so this can be undone.</p>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="app-button app-primary" onClick={confirmRestore}>Restore</button>
              <button type="button" className="app-button" onClick={() => setPendingRestoreId(null)}>Cancel</button>
            </div>
          </div>
        ) : null}

        {entries.length === 0 ? (
          <p>No snapshots yet. Auto snapshots are taken as you edit; press "Save a milestone" for a manual one.</p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {entries.map((entry) => (
              <li key={entry.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', paddingBottom: '0.4rem', borderBottom: '1px solid var(--apple-hairline)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{entry.kind}</span>
                  {entry.label ? <span>{entry.label}</span> : null}
                  <span style={{ fontSize: '0.72rem', color: 'var(--app-text-muted, inherit)' }}>{formatDateTime(entry.createdAt)}</span>
                  <button type="button" className="app-button" onClick={() => setPendingRestoreId(entry.id)}>Restore</button>
                  <button type="button" className="app-button" onClick={() => setDiffFor(diffFor === entry.id ? null : entry.id)}>Diff vs current</button>
                </div>
                {diffFor === entry.id ? (() => {
                  const d = diffOf(entry.id);
                  return d ? <div style={{ fontSize: '0.78rem' }}>+{d.added} / -{d.removed} lines{d.sameLength ? ' (same line count)' : ''}</div> : null;
                })() : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

// ---- Source view (+ AI co-writer panel) ----------------------------------------------------------------------------------------------------------------

const SourceView: React.FC<{
  state: AuteurScriptState;
  onChange: (next: AuteurScriptState) => void;
  parsed: ReturnType<typeof parseAuteurScript>;
  lintIssues: LintIssue[];
  auditFindings: AuditFinding[];
}> = ({ state, onChange, parsed, lintIssues, auditFindings }) => {
  const [draft, setDraft] = useState(state.scriptText);
  useEffect(() => setDraft(state.scriptText), [state.scriptText]);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [search, setSearch] = useState('');
  const [replace, setReplace] = useState('');

  const textAvailability = getPipelineTextAvailability();

  const [instruction, setInstruction] = useState('');
  const [patchBusy, setPatchBusy] = useState(false);
  const [patchPreview, setPatchPreview] = useState<{ patchedText: string; summary: string } | null>(null);
  const [patchError, setPatchError] = useState('');

  const [briefText, setBriefText] = useState('');
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftPreview, setDraftPreview] = useState<{ scriptText: string } | null>(null);
  const [draftError, setDraftError] = useState('');

  const [suggestBusy, setSuggestBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<ReviewSuggestion[] | null>(null);
  const [suggestError, setSuggestError] = useState('');

  const commit = (text: string) => {
    if (text === state.scriptText) return;
    onChange({ ...takeSnapshot(state, 'auto'), scriptText: text });
  };

  const jumpToLine = (lineNumber: number) => {
    const lines = draft.split('\n');
    let offset = 0;
    for (let i = 0; i < lineNumber - 1 && i < lines.length; i += 1) offset += lines[i].length + 1;
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(offset, offset + (lines[lineNumber - 1]?.length ?? 0));
    const lineHeight = 18;
    el.scrollTop = Math.max(0, (lineNumber - 3) * lineHeight);
  };

  const handleReplaceAll = () => {
    if (!search) return;
    const next = draft.split(search).join(replace);
    setDraft(next);
    commit(next);
  };

  const handleFormat = () => {
    const next = draft
      .split('\n')
      .map((line) => line.replace(/[ \t]+$/, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n');
    setDraft(next);
    commit(next);
  };

  const handleAskPatch = async () => {
    if (!instruction.trim() || !textAvailability.available) return;
    setPatchBusy(true);
    setPatchError('');
    setPatchPreview(null);
    const result = await proposeScriptPatch(state.scriptText, instruction.trim(), askStructuredJson);
    setPatchBusy(false);
    if ('error' in result) setPatchError(result.error);
    else setPatchPreview({ patchedText: result.patchedText, summary: result.summary });
  };

  const applyPatch = () => {
    if (!patchPreview) return;
    onChange({ ...takeSnapshot(state, 'manual', 'before AI patch'), scriptText: patchPreview.patchedText });
    setPatchPreview(null);
    setInstruction('');
  };

  const handleAskDraft = async () => {
    if (!briefText.trim() || !textAvailability.available) return;
    setDraftBusy(true);
    setDraftError('');
    setDraftPreview(null);
    const result = await proposeScriptDraft(briefText.trim(), askStructuredJson);
    setDraftBusy(false);
    if ('error' in result) setDraftError(result.error);
    else setDraftPreview({ scriptText: result.scriptText });
  };

  const applyDraft = () => {
    if (!draftPreview) return;
    onChange({ ...takeSnapshot(state, 'manual', 'before AI draft'), scriptText: draftPreview.scriptText });
    setDraftPreview(null);
    setBriefText('');
  };

  const handleAskSuggestions = async () => {
    if (!textAvailability.available) return;
    setSuggestBusy(true);
    setSuggestError('');
    setSuggestions(null);
    const result = await reviewScriptIssues(state.scriptText, lintIssues, auditFindings, askStructuredJson);
    setSuggestBusy(false);
    if ('error' in result) setSuggestError(result.error);
    else setSuggestions(result.suggestions);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <input type="text" className="app-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find" style={{ flex: '1 1 160px' }} />
        <input type="text" className="app-input" value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="Replace with" style={{ flex: '1 1 160px' }} />
        <button type="button" className="app-button" onClick={handleReplaceAll} disabled={!search}>Replace All</button>
        <button type="button" className="app-button" onClick={handleFormat}>Format</button>
      </div>

      <textarea
        ref={textareaRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => commit(draft)}
        spellCheck={false}
        rows={18}
        style={monoTextareaStyle}
        aria-label="Script source"
      />

      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 300px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h3 style={{ margin: 0 }}>Lint</h3>
          </div>
          {lintIssues.length === 0 ? <p>No lint issues.</p> : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {lintIssues.map((issue, i) => (
                <li key={i} style={{ marginBottom: '0.3rem' }}>
                  <button
                    type="button"
                    onClick={() => jumpToLine(issue.line)}
                    style={{ textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', color: issue.severity === 'error' ? 'var(--app-danger)' : 'var(--app-accent-strong)', padding: 0 }}
                  >
                    [{issue.severity}] {issue.ruleName} (line {issue.line}): {issue.message}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div style={{ flex: '1 1 300px' }}>
          <h3 style={{ margin: 0 }}>Audit (five lenses)</h3>
          {auditFindings.length === 0 ? <p>No audit findings.</p> : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {auditFindings.map((finding, i) => (
                <li key={i} style={{ marginBottom: '0.3rem' }}>
                  {finding.line ? (
                    <button
                      type="button"
                      onClick={() => jumpToLine(finding.line!)}
                      style={{ textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--app-text)', padding: 0 }}
                    >
                      [{finding.lensName}] {finding.message}
                    </button>
                  ) : (
                    <span>[{finding.lensName}] {finding.message}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="app-button" onClick={() => { void handleAskSuggestions(); }} disabled={suggestBusy || !textAvailability.available} title={textAvailability.available ? undefined : textAvailability.reason}>
            {suggestBusy ? 'Asking…' : 'Get AI suggestions'}
          </button>
          {!textAvailability.available ? <p role="alert">{textAvailability.reason}</p> : null}
          {suggestError ? <p role="alert">{suggestError}</p> : null}
          {suggestions ? (
            suggestions.length === 0 ? <p>No suggestions.</p> : (
              <ul>
                {suggestions.map((s, i) => (
                  <li key={i}>{s.message}{s.relatedLine ? ` (line ${s.relatedLine})` : ''}</li>
                ))}
              </ul>
            )
          ) : null}
        </div>
      </div>

      <div className="app-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <h3 style={{ margin: 0 }}>AI co-writer</h3>
        {!textAvailability.available ? <p role="alert">{textAvailability.reason}</p> : null}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <label htmlFor="auteur-ai-instruction">Instruction</label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input id="auteur-ai-instruction" type="text" className="app-input" value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="e.g. Add a reaction beat after S2" style={{ flex: '1 1 auto' }} />
            <button type="button" className="app-button" disabled={patchBusy || !instruction.trim() || !textAvailability.available} onClick={() => { void handleAskPatch(); }}>
              {patchBusy ? 'Asking…' : 'Ask AI to patch the script'}
            </button>
          </div>
          {patchError ? <p role="alert">{patchError}</p> : null}
          {patchPreview ? (
            <div style={{ ...boxStyle }}>
              <p>Old length {state.scriptText.length} → new length {patchPreview.patchedText.length}. Summary: {patchPreview.summary}</p>
              <textarea readOnly value={patchPreview.patchedText} rows={8} style={monoTextareaStyle} />
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem' }}>
                <button type="button" className="app-button app-primary" onClick={applyPatch}>Apply</button>
                <button type="button" className="app-button" onClick={() => setPatchPreview(null)}>Discard</button>
              </div>
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <label htmlFor="auteur-ai-brief">One-paragraph brief</label>
          <textarea id="auteur-ai-brief" value={briefText} onChange={(e) => setBriefText(e.target.value)} rows={3} style={monoTextareaStyle} placeholder="Describe the scene you want drafted…" />
          <button type="button" className="app-button" disabled={draftBusy || !briefText.trim() || !textAvailability.available} onClick={() => { void handleAskDraft(); }} style={{ alignSelf: 'flex-start' }}>
            {draftBusy ? 'Drafting…' : 'Draft a new script from this brief'}
          </button>
          {draftError ? <p role="alert">{draftError}</p> : null}
          {draftPreview ? (
            <div style={{ ...boxStyle }}>
              <p>This will REPLACE your current script ({state.scriptText.length} characters) with a new draft ({draftPreview.scriptText.length} characters).</p>
              <textarea readOnly value={draftPreview.scriptText} rows={8} style={monoTextareaStyle} />
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem' }}>
                <button type="button" className="app-button app-primary" onClick={applyDraft}>Apply (replace script)</button>
                <button type="button" className="app-button" onClick={() => setDraftPreview(null)}>Discard</button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {parsed.errors.length > 0 ? (
        <div role="alert">
          <strong>Parse errors:</strong>
          <ul>
            {parsed.errors.map((err, i) => <li key={i}>Line {err.line}: {err.message}</li>)}
          </ul>
        </div>
      ) : null}
    </div>
  );
};

// ---- Export view ----------------------------------------------------------------------------------------------------------------

const RECIPES: { id: ExportRecipe; label: string }[] = [
  { id: 'split-by-type', label: 'Split by type' },
  { id: 'shot-list', label: 'Shot list' },
  { id: 'chronological', label: 'Chronological' },
];

const ExportView: React.FC<{ parsed: ReturnType<typeof parseAuteurScript>; scriptText: string }> = ({ parsed, scriptText }) => {
  const [recipe, setRecipe] = useState<ExportRecipe>('shot-list');
  const [result, setResult] = useState('');
  const [copied, setCopied] = useState(false);

  const handleGenerate = () => setResult(exportAuteurScript(parsed, scriptText, recipe));

  const handleCopy = () => {
    if (!result) return;
    void navigator.clipboard?.writeText(result);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    if (!result) return;
    const blob = new Blob([result], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'auteur-script-export.txt');
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div role="group" aria-label="Export recipe" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        {RECIPES.map((r) => (
          <label key={r.id} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <input type="radio" name="auteur-export-recipe" checked={recipe === r.id} onChange={() => setRecipe(r.id)} />
            {r.label}
          </label>
        ))}
      </div>
      <button type="button" className="app-button app-primary" onClick={handleGenerate} style={{ alignSelf: 'flex-start' }}>Generate</button>
      <textarea readOnly value={result} placeholder="Press Generate to see the export here." rows={14} style={monoTextareaStyle} />
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button type="button" className="app-button" onClick={handleCopy} disabled={!result}>{copied ? 'Copied' : 'Copy'}</button>
        <button type="button" className="app-button" onClick={handleDownload} disabled={!result}>Download .txt</button>
      </div>
    </div>
  );
};

// ---- Eval view ----------------------------------------------------------------------------------------------------------------

const EvalView: React.FC<{ scriptText: string }> = ({ scriptText }) => {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoIsObjectUrl, setVideoIsObjectUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [excerpt, setExcerpt] = useState(scriptText);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<EvalResult | null>(null);

  useEffect(() => () => {
    if (videoIsObjectUrl && videoUrl) URL.revokeObjectURL(videoUrl);
  }, [videoIsObjectUrl, videoUrl]);

  const geminiAvailability = getPipelineTextAvailability({ providerId: 'gemini-api' });

  const handleFileChosen = (file: File | null) => {
    if (!file) return;
    if (videoIsObjectUrl && videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
    setVideoIsObjectUrl(true);
  };

  const handleLoadUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    if (videoIsObjectUrl && videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(trimmed);
    setVideoIsObjectUrl(false);
  };

  /**
   * Adapter from `evalReview.ts`'s `CallVideoReview` payload shape to the real
   * `reviewShotVideoWithGemini` in `src/services/geminiService.ts`. The two shapes are
   * deliberately close but not identical: `CallVideoReview` has no `references`/`usage`, and its
   * `video` field is typed as a plain string (a URL) rather than `File | string`. Since this view
   * always has a URL (an object URL for a local file, or a typed-in remote URL — never a raw
   * `File`), `payload.video` and `payload.videoUrl` are passed straight through unchanged.
   */
  const callVideoReview = async (payload: { video: string; videoUrl: string; prompt: string; fps?: number }): Promise<unknown> => reviewShotVideoWithGemini({
    video: payload.video,
    videoUrl: payload.videoUrl,
    prompt: payload.prompt,
    fps: payload.fps,
  });

  const handleRunEval = async () => {
    if (!videoUrl || !geminiAvailability.available) return;
    setBusy(true);
    setResult(null);
    const outcome = await evaluateClipAgainstScript(videoUrl, excerpt, callVideoReview);
    setBusy(false);
    setResult(outcome);
  };

  const disabledReason = !videoUrl ? 'Load a reference video first.' : !geminiAvailability.available ? geminiAvailability.reason : undefined;

  const overallColor = (match: string): string => (
    match === 'strong' ? 'var(--app-success)' : match === 'partial' ? 'var(--app-accent-strong)' : match === 'weak' ? '#b8860b' : 'var(--app-danger)'
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div className="app-card">
        <h3 style={{ marginTop: 0 }}>Reference video</h3>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <label className="app-button app-input-file">
            Choose video file
            <input type="file" accept="video/*" onChange={(e) => handleFileChosen(e.target.files?.[0] ?? null)} style={{ display: 'none' }} />
          </label>
          <input type="text" className="app-input" placeholder="https://example.com/clip.mp4" value={urlDraft} onChange={(e) => setUrlDraft(e.target.value)} style={{ flex: '1 1 220px' }} />
          <button type="button" className="app-button" onClick={handleLoadUrl}>Load URL</button>
        </div>
        {videoUrl ? <video src={videoUrl} controls style={{ width: '100%', maxHeight: '320px', marginTop: '0.5rem', borderRadius: 'var(--radius-md)' }} /> : <p>No video loaded yet.</p>}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        <label htmlFor="auteur-eval-excerpt">Relevant script excerpt</label>
        <textarea id="auteur-eval-excerpt" value={excerpt} onChange={(e) => setExcerpt(e.target.value)} rows={8} style={monoTextareaStyle} />
      </div>

      <button type="button" className="app-button app-primary" disabled={busy || Boolean(disabledReason)} title={disabledReason} onClick={() => { void handleRunEval(); }} style={{ alignSelf: 'flex-start' }}>
        {busy ? 'Running…' : 'Run Eval'}
      </button>
      {disabledReason ? <p>{disabledReason}</p> : null}

      {result ? (
        !('error' in result) ? (
          <div className="app-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <span style={{ alignSelf: 'flex-start', padding: '0.2rem 0.6rem', borderRadius: '999px', color: '#fff', fontWeight: 700, background: overallColor(result.overallMatch) }}>
              {result.overallMatch}
            </span>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {result.scorecards.map((card: EvalScorecard, i: number) => (
                <li key={i} style={{ marginBottom: '0.3rem' }}>
                  <strong>{card.label}</strong>: {'★'.repeat(Math.round(card.score))}{'☆'.repeat(3 - Math.round(card.score))} ({card.score.toFixed(1)}/3)
                  {card.note ? <div style={{ fontSize: '0.8rem', color: 'var(--app-text-muted, inherit)' }}>{card.note}</div> : null}
                </li>
              ))}
            </ul>
            {result.primaryIssue ? <p><strong>Primary issue:</strong> {result.primaryIssue}</p> : null}
          </div>
        ) : (
          <p role="alert">{result.error}</p>
        )
      ) : null}
    </div>
  );
};

// ---- Top-level workspace ----------------------------------------------------------------------------------------------------------------

const AuteurScriptStudioWorkspace: React.FC<AuteurScriptStudioWorkspaceProps> = ({ state, onChange, shotPrompts, storyBibleScript }) => {
  void shotPrompts;
  void storyBibleScript;

  const safeState: AuteurScriptState = state && typeof state.scriptText === 'string' ? state : EMPTY_AUTEUR_SCRIPT_STATE;

  const [activeTab, setActiveTab] = useState<ViewTab>('live');
  const [title, setTitle] = useState('Auteur Script Studio');
  const [showLibrary, setShowLibrary] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const parsed = useMemo(() => parseAuteurScript(safeState.scriptText), [safeState.scriptText]);
  const lintIssues = useMemo(() => lintAuteurScript(parsed, safeState.scriptText), [parsed, safeState.scriptText]);
  const auditFindings = useMemo(() => auditAuteurScript(parsed, safeState.scriptText), [parsed, safeState.scriptText]);

  return (
    <div className="app-page-scroll" style={{ padding: '1rem' }}>
      <ActionBar title={title} hint="Write, review and export a script in the Auteur Script grammar.">
        <input
          type="text"
          className="app-input"
          value={title}
          onChange={(e) => setTitle(e.target.value || 'Auteur Script Studio')}
          aria-label="Scene title"
          style={{ maxWidth: '220px', marginRight: '0.5rem' }}
        />
        <button type="button" className="app-button" onClick={() => setShowLibrary(true)}>Library</button>
        <button type="button" className="app-button" onClick={() => setShowHistory(true)}>Version History</button>
      </ActionBar>

      <div role="tablist" aria-label="Auteur Script Studio views" style={{ display: 'flex', gap: '0.4rem', margin: '0.75rem 0', flexWrap: 'wrap' }}>
        {VIEW_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`app-button${activeTab === tab.id ? ' app-primary' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {parsed.errors.length > 0 && activeTab !== 'source' ? (
        <div role="alert" style={{ marginBottom: '0.75rem' }}>
          <strong>Parse errors:</strong>
          <ul>
            {parsed.errors.map((err, i) => <li key={i}>Line {err.line}: {err.message}</li>)}
          </ul>
        </div>
      ) : null}

      {activeTab === 'live' ? (
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <StagingPanel blocks={parsed.blocks} onEditInSource={() => setActiveTab('source')} />
          <ExecutionPanel states={parsed.executionStates} />
        </div>
      ) : null}

      {activeTab === 'graph' ? <GraphView states={parsed.executionStates} /> : null}

      {activeTab === 'timeline' ? <TimelineView states={parsed.executionStates} /> : null}

      {activeTab === 'source' ? (
        <SourceView state={safeState} onChange={onChange} parsed={parsed} lintIssues={lintIssues} auditFindings={auditFindings} />
      ) : null}

      {activeTab === 'export' ? <ExportView parsed={parsed} scriptText={safeState.scriptText} /> : null}

      {activeTab === 'eval' ? <EvalView scriptText={safeState.scriptText} /> : null}

      {showLibrary ? <LibraryPanel state={safeState} onChange={onChange} onClose={() => setShowLibrary(false)} /> : null}
      {showHistory ? <VersionHistoryPanel state={safeState} onChange={onChange} onClose={() => setShowHistory(false)} /> : null}
    </div>
  );
};

export default AuteurScriptStudioWorkspace;
