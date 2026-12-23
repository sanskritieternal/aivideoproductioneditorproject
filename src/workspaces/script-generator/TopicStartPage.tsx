import React, { useEffect, useRef, useState } from 'react';
import { RESEARCH_MODE_LABELS, type ResearchMode } from '../../scriptgen/research.ts';
import {
  LENGTH_PRESETS, MAX_CUSTOM_SECONDS, MAX_EPISODES, MIN_CUSTOM_SECONDS, askForDetails,
  type LengthPreset, type NicheSetup, type ProposedDetails, type TopicDetails, type TopicRow,
} from '../../scriptgen/topics.ts';

export type StartChoices = { details: TopicDetails; rules: 'follow' | 'skip'; research: ResearchMode; approval: 'run-all' | 'step-by-step' };

type Props = {
  row: TopicRow;
  nicheName: string;
  /** What the film starts with: the niche's setup, with the channel's choices on top when a channel is chosen. */
  setup: NicheSetup;
  /** The channel the film is for: its characters fill the character box, and its other choices go into the brief. */
  channel?: { name: string; characters: string[]; mustAvoid: string } | null;
  /** Whether a text model is ready, and why not when it is not. */
  ai: { available: boolean; reason?: string };
  onBack: () => void;
  onSave: (details: TopicDetails) => void;
  onStart: (choices: StartChoices) => void;
};

/** What the model proposed for a topic in this window, so opening the same topic again does not ask again. */
const proposed = new Map<string, ProposedDetails>();

const linesOf = (text: string): string[] => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

/**
 * The page a topic opens when you press Use. Everything is already filled in: the niche's setup (length, audience), episodes as 1,
 * and, when a text model is ready, the characters, moral and must-include for this topic. You only check it and change what you want.
 */
export const TopicStartPage: React.FC<Props> = ({ row, nicheName, setup, channel, ai, onBack, onSave, onStart }) => {
  const key = `${row.typeId}|${row.topic}`;
  const saved = row.details;
  const source = channel ? `the channel "${channel.name}"` : 'the niche setup';
  const [audience, setAudience] = useState(saved.audience ?? setup.audience);
  const [length, setLength] = useState<LengthPreset>(saved.length ?? 'standard');
  const [seconds, setSeconds] = useState(String(saved.lengthSeconds ?? setup.lengthSeconds ?? '180'));
  const [episodes, setEpisodes] = useState(saved.episodes ?? 1);
  const [characters, setCharacters] = useState([...new Set([...(channel?.characters ?? []), ...(saved.characters ?? [])])].join('\n'));
  const [moral, setMoral] = useState(saved.moral ?? '');
  const [mustInclude, setMustInclude] = useState(saved.mustInclude ?? '');
  const [mustAvoid, setMustAvoid] = useState(saved.mustAvoid ?? '');
  const [rules, setRules] = useState<'follow' | 'skip'>('follow');
  const [research, setResearch] = useState<ResearchMode>(setup.researchMode);
  const [approval, setApproval] = useState<'run-all' | 'step-by-step'>('run-all');
  const [fill, setFill] = useState<{ state: 'idle' | 'working' | 'done' | 'failed'; text?: string }>({ state: 'idle' });
  const asked = useRef('');

  /** Puts the proposed details into the boxes that are still empty (or all of them when `all`). */
  const apply = (found: ProposedDetails, all: boolean) => {
    // The channel's own characters are never replaced by proposed ones.
    if ((all && !channel?.characters.length) || !characters.trim()) setCharacters(found.characters.join('\n'));
    if (all || !moral.trim()) setMoral(found.moral);
    if (all || !mustInclude.trim()) setMustInclude(found.mustInclude);
    if (all || !mustAvoid.trim()) setMustAvoid(found.mustAvoid);
    if ((all || !saved.episodes) && found.episodes > 1) setEpisodes(found.episodes);
  };
  const ask = async (all: boolean) => {
    setFill({ state: 'working' });
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const found = await askForDetails(askStructuredJson, nicheName, row.type, row.topic, setup);
      proposed.set(key, found);
      apply(found, all);
      setFill({ state: 'done' });
    } catch (error) {
      setFill({ state: 'failed', text: error instanceof Error ? error.message : String(error) });
    }
  };

  // Opening a topic asks the model once for the details this topic does not have yet.
  useEffect(() => {
    if (asked.current === key) return;
    asked.current = key;
    const have = proposed.get(key);
    if (have) { apply(have, false); setFill({ state: 'done' }); return; }
    const missing = !(saved.characters?.length || channel?.characters.length) || !saved.moral || !saved.mustInclude || !saved.mustAvoid;
    if (ai.available && missing) void ask(false);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const castLines = linesOf(characters);
  const collect = (): TopicDetails => {
    const out: TopicDetails = { ...saved, audience: audience.trim() === setup.audience ? undefined : audience, length, episodes, characters: castLines, cast: castLines.length || undefined, moral, mustInclude, mustAvoid };
    if (length === 'custom') out.lengthSeconds = Number(seconds); else delete out.lengthSeconds;
    return out;
  };
  /** The channel's own characters are not saved with the topic: another channel can use the same topic with its own. */
  const forTopic = (details: TopicDetails): TopicDetails => {
    if (!channel?.characters.length) return details;
    const own = castLines.filter((line) => !channel.characters.includes(line));
    return { ...details, characters: own.length ? own : undefined, cast: own.length || undefined };
  };
  const badSeconds = length === 'custom' && !(Number(seconds) >= MIN_CUSTOM_SECONDS && Number(seconds) <= MAX_CUSTOM_SECONDS);

  return (
    <div className="sg-page" data-testid="topic-start-page">
      <div className="sg-editor__head">
        <div>
          <h2>Start this film</h2>
          <p><strong>{row.topic}</strong><br /><span className="sg-hint">{nicheName} · {row.type}</span></p>
        </div>
        <button type="button" className="app-button app-secondary" onClick={onBack}>Back to topics</button>
      </div>
      <p className={fill.state === 'failed' ? 'sg-warning' : 'sg-hint'} role="status">
        {fill.state === 'working' && 'Filling in the characters, moral and more for this topic…'}
        {fill.state === 'done' && 'Everything below is filled in for this topic. Check it and change what you want; nothing is final until you start the brief.'}
        {fill.state === 'failed' && `The model could not fill in the details: ${fill.text} The rest is filled in from ${source}.`}
        {fill.state === 'idle' && (ai.available ? `Filled in from ${source}. Press "Fill in with AI" for the characters, moral and more.` : `Filled in from ${source}. Characters, moral and must-include stay empty until a text model is ready (${ai.reason ?? 'Settings'}).`)}
      </p>

      <section className="sg-card" aria-label="Details for this topic">
        <div className="sg-grid sg-grid--brief">
          <label className="sg-field sg-field--wide"><span className="sg-field__label">Audience</span>
            <input className="sg-input" aria-label="Topic audience" value={audience} onChange={(event) => setAudience(event.target.value)} />
            <span className="sg-example">From {source}. Example: Children 4 to 6 and their parents.</span></label>
          <label className="sg-field"><span className="sg-field__label">Length</span>
            <select className="sg-input" aria-label="Topic length" value={length} onChange={(event) => setLength(event.target.value as LengthPreset)}>
              {LENGTH_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.id === 'standard' ? `Standard (${channel?.name ?? nicheName}: ${setup.lengthSeconds} seconds)` : preset.label}</option>)}
            </select></label>
          {length === 'custom' && (
            <label className="sg-field"><span className="sg-field__label">Custom length (seconds)</span>
              <input className="sg-input" type="number" min={MIN_CUSTOM_SECONDS} max={MAX_CUSTOM_SECONDS} aria-label="Custom length in seconds" value={seconds} onChange={(event) => setSeconds(event.target.value)} />
              <span className={badSeconds ? 'sg-warning' : 'sg-hint'}>{badSeconds ? `Use ${MIN_CUSTOM_SECONDS} to ${MAX_CUSTOM_SECONDS} seconds.` : `${Math.round((Number(seconds) / 60) * 10) / 10} minutes`}</span></label>
          )}
          <label className="sg-field"><span className="sg-field__label">Episodes (1 = a single film)</span>
            <input className="sg-input" type="number" min={1} max={MAX_EPISODES} aria-label="Episodes" value={episodes} onChange={(event) => setEpisodes(Math.max(1, Math.min(MAX_EPISODES, Number(event.target.value) || 1)))} />
            <span className="sg-hint">A story told once is 1. More than one makes a series: one run for each episode (up to {MAX_EPISODES}).</span></label>
          <label className="sg-field sg-field--wide"><span className="sg-field__label">Main characters ({castLines.length})</span>
            <textarea className="sg-input sg-textarea" rows={4} aria-label="Main characters" placeholder="One character a line: a name and a short role" value={characters} onChange={(event) => setCharacters(event.target.value)} />
            <span className="sg-example">Example: Pip, a shy hedgehog who hosts the party. Leave empty for a film with only a narrator.</span></label>
          <label className="sg-field sg-field--wide"><span className="sg-field__label">Moral or takeaway</span>
            <input className="sg-input" aria-label="Moral" placeholder="The lesson the viewer takes away" value={moral} onChange={(event) => setMoral(event.target.value)} />
            <span className="sg-example">It becomes the promise of the brief.</span></label>
          <label className="sg-field sg-field--wide"><span className="sg-field__label">Must include</span>
            <textarea className="sg-input sg-textarea" rows={3} aria-label="Topic must include" value={mustInclude} onChange={(event) => setMustInclude(event.target.value)} />
            <span className="sg-example">Example: a glowing lantern; a song in the middle.</span></label>
          <label className="sg-field sg-field--wide"><span className="sg-field__label">Must avoid</span>
            <textarea className="sg-input sg-textarea" rows={3} aria-label="Topic must avoid" value={mustAvoid} onChange={(event) => setMustAvoid(event.target.value)} />
            <span className="sg-example">{channel?.mustAvoid ? `The channel also keeps out: ${channel.mustAvoid}` : 'Example: scary moments; real brands.'}</span></label>
        </div>
        <div className="sg-actions">
          <button type="button" className="app-button app-secondary" disabled={!ai.available || fill.state === 'working'} title={ai.available ? 'Ask the text model again; it replaces the characters, moral and the two lists' : ai.reason} onClick={() => { void ask(true); }}>{fill.state === 'working' ? 'Filling in…' : 'Fill in with AI'}</button>
          <button type="button" className="app-button app-secondary" disabled={badSeconds} onClick={() => onSave(forTopic(collect()))}>Save these details with the topic</button>
        </div>
      </section>

      <section className="sg-card" aria-label="How the film is made">
        <div className="sg-grid sg-grid--brief">
          <fieldset className="sg-field"><legend className="sg-field__label">Rules</legend>
            <label className="sg-chip"><input type="radio" name="topic-rules" checked={rules === 'follow'} onChange={() => setRules('follow')} /> Follow the niche's default rules</label>
            <label className="sg-chip"><input type="radio" name="topic-rules" checked={rules === 'skip'} onChange={() => setRules('skip')} /> Skip the niche rules</label>
          </fieldset>
          <label className="sg-field"><span className="sg-field__label">Research</span>
            <select className="sg-input" aria-label="Research for this film" value={research} onChange={(event) => setResearch(event.target.value as ResearchMode)}>
              {(['full', 'light', 'none'] as ResearchMode[]).map((mode) => <option key={mode} value={mode}>{RESEARCH_MODE_LABELS[mode]}</option>)}
            </select>
          </label>
          <fieldset className="sg-field"><legend className="sg-field__label">After the brief</legend>
            <label className="sg-chip"><input type="radio" name="topic-approval" checked={approval === 'run-all'} onChange={() => setApproval('run-all')} /> Run all (the model goes through the steps)</label>
            <label className="sg-chip"><input type="radio" name="topic-approval" checked={approval === 'step-by-step'} onChange={() => setApproval('step-by-step')} /> Stop after each step</label>
          </fieldset>
        </div>
        <p className="sg-hint">The setup of {channel ? channel.name : nicheName} fills the brief{channel ? ', with the look, language and music of the channel' : ''}. The brief opens first, so you can change anything before the steps run.</p>
        <div className="sg-actions"><button type="button" className="app-button app-primary" disabled={badSeconds || fill.state === 'working'} onClick={() => onStart({ details: collect(), rules, research, approval })}>Start the brief</button></div>
      </section>
    </div>
  );
};
