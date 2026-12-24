import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { ActionBar } from '../components/calm/CalmParts';
import type { ShotPrompt } from '../types.ts';
import {
  EMPTY_AUTEUR_SCRIPT_STATE,
  type AuteurScriptState,
  type InlineTag,
  type MacroState,
} from '../auteurScript/types.ts';
import { parseAuteurScript } from '../auteurScript/grammarParser.ts';
import { lintAuteurScript, type LintIssue } from '../auteurScript/linter.ts';
import { auditAuteurScript, type AuditFinding } from '../auteurScript/audit.ts';
import { reviewScriptIssues, type ReviewSuggestion } from '../auteurScript/aiCoWriter.ts';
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
import { activeBranchId, listBranches } from '../auteurScript/branches.ts';
import { openCards } from '../auteurScript/changeCards.ts';
import { BranchPanel } from '../auteurScript/ui/BranchPanel';
import { ChangeCardList, CoWriterPanel } from '../auteurScript/ui/ChangeCards';
import { EVAL_MODELS, EvalView } from '../auteurScript/ui/EvalView';
import { ExportView } from '../auteurScript/ui/ExportView';
import { LiveView } from '../auteurScript/ui/LiveView';
import { TextModelButton, when as formatDateTime } from '../auteurScript/ui/parts';
import { useAuteurAgent } from '../auteurScript/ui/useAuteurAgent';
import { useAuteurStudio, type AuteurStudio } from '../auteurScript/ui/useAuteurStudio';

/**
 * Auteur Script Studio — a text-first screenwriting page for the "Auteur Script" plain-text grammar (see
 * `src/auteurScript/types.ts`). The rules live in `src/auteurScript/*`, the larger views in `src/auteurScript/ui/*`.
 *
 * The script text is the only copy of the script. Live edits lines of that text (`liveEdit.ts`, with round-trip tests), Source shows
 * the same text, and AI answers are change cards that touch it only after a yes (`changeCards.ts`).
 */

interface AuteurScriptStudioWorkspaceProps {
  state: AuteurScriptState;
  onChange: (next: AuteurScriptState) => void;
  shotPrompts: ShotPrompt[];
  storyBibleScript: string;
}

type ViewTab = 'live' | 'graph' | 'timeline' | 'source' | 'export' | 'eval' | 'branches';

const VIEW_TABS: { id: ViewTab; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'graph', label: 'Graph' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'source', label: 'Source' },
  { id: 'export', label: 'Export' },
  { id: 'eval', label: 'Eval' },
  { id: 'branches', label: 'Branches' },
];

type SegmentKind = 'dialogue' | 'camera' | 'foley' | 'music' | 'plain';
/** Fill colours that carry white text in dark and light; music and lines without a tag use the plain text colour. */
const SEGMENT_CLASS: Record<SegmentKind, string> = {
  dialogue: 'bg-success-fill text-white',
  camera: 'bg-accent-fill text-white',
  foley: 'bg-warn-fill text-white',
  music: 'bg-raised text-fg',
  plain: 'bg-card text-fg-muted',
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
              <div style={{ fontSize: 'var(--fs-2xs)' }}>{state.firstLine.rawLine.slice(0, 60)}</div>
              <div>
                {uniqueSlots.length === 0 ? (
                  <span style={{ fontSize: 'var(--fs-2xs)', color: 'var(--app-text-muted, inherit)' }}>No camera cue</span>
                ) : uniqueSlots.map((slot) => (
                  <span key={slot} className={SEGMENT_CLASS.camera} style={{ fontSize: 'var(--fs-2xs)', fontWeight: 700, padding: '0.1rem 0.4rem', borderRadius: '999px', marginRight: '0.25rem' }}>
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
      <div style={{ display: 'flex', gap: '1rem', fontSize: 'var(--fs-2xs)', flexWrap: 'wrap' }}>
        {(Object.keys(SEGMENT_CLASS) as SegmentKind[]).map((kind) => (
          <span key={kind} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <span className={SEGMENT_CLASS[kind]} style={{ width: '10px', height: '10px', borderRadius: '2px', border: '1px solid var(--app-border-strong)', display: 'inline-block' }} />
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
              className={SEGMENT_CLASS[kind]}
              style={{
                flex: `${weight} 1 0`,
                borderRight: '1px solid var(--app-border-strong)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 'var(--fs-2xs)',
                fontWeight: 700,
                overflow: 'hidden',
              }}
            >
              S{state.index}
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', fontSize: 'var(--fs-2xs)', gap: '0.5rem', flexWrap: 'wrap' }}>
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
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, true, onClose);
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
      if (text !== null) onChange({ ...takeSnapshot(state, 'pre-restore'), scriptText: text });
    }
    setPendingLoadId(null);
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Library" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '2rem' }}>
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
                {doc.folder ? <span style={{ fontSize: 'var(--fs-2xs)', color: 'var(--app-text-muted, inherit)' }}>({doc.folder})</span> : null}
                {doc.tags?.length ? <span style={{ fontSize: 'var(--fs-2xs)' }}>{doc.tags.join(', ')}</span> : null}
                <span style={{ fontSize: 'var(--fs-2xs)', color: 'var(--app-text-muted, inherit)' }}>{formatDateTime(doc.updatedAt)}</span>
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
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, true, onClose);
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
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Version History" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '2rem' }}>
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
                  <span style={{ fontSize: 'var(--fs-2xs)', color: 'var(--app-text-muted, inherit)' }}>{formatDateTime(entry.createdAt)}</span>
                  <button type="button" className="app-button" onClick={() => setPendingRestoreId(entry.id)}>Restore</button>
                  <button type="button" className="app-button" onClick={() => setDiffFor(diffFor === entry.id ? null : entry.id)}>Diff vs current</button>
                </div>
                {diffFor === entry.id ? (() => {
                  const d = diffOf(entry.id);
                  return d ? <div style={{ fontSize: 'var(--fs-2xs)' }}>+{d.added} / -{d.removed} lines{d.sameLength ? ' (same line count)' : ''}</div> : null;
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
  studio: AuteurStudio;
}> = ({ state, onChange, parsed, lintIssues, auditFindings, studio }) => {
  const [draft, setDraft] = useState(state.scriptText);
  useEffect(() => setDraft(state.scriptText), [state.scriptText]);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [search, setSearch] = useState('');
  const [replace, setReplace] = useState('');

  const [suggestions, setSuggestions] = useState<ReviewSuggestion[] | null>(null);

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

  const handleAskSuggestions = () => studio.say(async () => {
    setSuggestions(null);
    const result = await studio.askText('Get suggestions', (ask) => reviewScriptIssues(state.scriptText, lintIssues, auditFindings, ask));
    if ('error' in result) throw new Error(result.error);
    setSuggestions(result.suggestions);
  });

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
          <TextModelButton label="Get suggestions" busy={studio.busy} onClick={handleAskSuggestions} />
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

      <CoWriterPanel studio={studio} />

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

// ---- Top-level workspace ----------------------------------------------------------------------------------------------------------------

const AuteurScriptStudioWorkspace: React.FC<AuteurScriptStudioWorkspaceProps> = ({ state, onChange, shotPrompts, storyBibleScript }) => {
  void shotPrompts;
  void storyBibleScript;

  const safeState: AuteurScriptState = state && typeof state.scriptText === 'string' ? state : EMPTY_AUTEUR_SCRIPT_STATE;

  const [activeTab, setActiveTab] = useState<ViewTab>('live');
  const [showLibrary, setShowLibrary] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [evalModel, setEvalModel] = useState<string>(EVAL_MODELS[0].id);

  const studio = useAuteurStudio(safeState, onChange);
  useAuteurAgent(studio, { evalModel, setEvalModel, models: EVAL_MODELS.map((entry) => entry.id) });
  const { parsed } = studio;
  const waiting = openCards(safeState.proposal).length;
  const branchName = listBranches(safeState).find((branch) => branch.id === activeBranchId(safeState))?.name ?? 'Main';
  const lintIssues = useMemo(() => lintAuteurScript(parsed, safeState.scriptText), [parsed, safeState.scriptText]);
  const auditFindings = useMemo(() => auditAuteurScript(parsed, safeState.scriptText), [parsed, safeState.scriptText]);

  return (
    <div className="app-page-scroll" style={{ padding: '1rem 1rem 5rem' }}>
      <ActionBar title="Auteur Script Studio" hint="Write, review and export a script in the Auteur Script grammar.">
        {safeState.scriptText === EMPTY_AUTEUR_SCRIPT_STATE.scriptText && <span className="pk-chip" title="This is the script that ships with the app, not your project's">Example script</span>}
        <span className="text-xs text-fg-muted">Branch: {branchName}</span>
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
            {tab.label}{tab.id === 'source' && waiting ? ` (${waiting})` : ''}
          </button>
        ))}
      </div>

      <div aria-live="polite">
        {studio.busy ? <p className="my-2 text-sm text-fg-muted">{studio.busy}... please wait.</p> : null}
        {studio.message ? <p role={studio.message.bad ? 'alert' : undefined} className={`my-2 text-sm ${studio.message.bad ? 'text-danger' : 'text-fg'}`}>{studio.message.text}</p> : null}
      </div>
      <ChangeCardList studio={studio} />

      {parsed.errors.length > 0 && activeTab !== 'source' ? (
        <div role="alert" style={{ marginBottom: '0.75rem' }}>
          <strong>Parse errors:</strong>
          <ul>
            {parsed.errors.map((err, i) => <li key={i}>Line {err.line}: {err.message}</li>)}
          </ul>
        </div>
      ) : null}

      {activeTab === 'live' ? <LiveView studio={studio} /> : null}

      {activeTab === 'graph' ? <GraphView states={parsed.executionStates} /> : null}

      {activeTab === 'timeline' ? <TimelineView states={parsed.executionStates} /> : null}

      {activeTab === 'source' ? (
        <SourceView state={safeState} onChange={onChange} parsed={parsed} lintIssues={lintIssues} auditFindings={auditFindings} studio={studio} />
      ) : null}

      {activeTab === 'export' ? <ExportView studio={studio} /> : null}

      {activeTab === 'eval' ? <EvalView studio={studio} model={evalModel} onModel={setEvalModel} /> : null}

      {activeTab === 'branches' ? <BranchPanel studio={studio} /> : null}

      {showLibrary ? <LibraryPanel state={safeState} onChange={onChange} onClose={() => setShowLibrary(false)} /> : null}
      {showHistory ? <VersionHistoryPanel state={safeState} onChange={onChange} onClose={() => setShowHistory(false)} /> : null}
    </div>
  );
};

export default AuteurScriptStudioWorkspace;
