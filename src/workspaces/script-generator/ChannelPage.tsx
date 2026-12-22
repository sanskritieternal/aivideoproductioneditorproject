import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActionBar } from '../../components/calm/CalmParts';
import { CAPTION_STYLES } from '../../captionStyles/captionStyles';
import { confirmAction } from '../../services/appDialogs';
import { describeProfile, lockVoice } from '../../services/characterVoice';
import { narratorFromProfile, narratorOwnProfile } from '../../services/narratorVoice';
import { fetchEdgeVoices, type EdgeVoice } from '../../services/voiceStudio';
import type { ReferenceItem, StoryBible } from '../../types';
import { ASPECT_RATIOS, NARRATOR_VOICES, PRODUCTION_FORMATS } from '../../scriptgen/brief.ts';
import {
  CHANNEL_STARTS, MAX_CHANNEL_CHARACTERS, NARRATOR_SETUPS, ON_SCREEN_TEXT, channelProblems, languageCode,
  type Channel, type ChannelCharacter, type ChannelStart,
} from '../../scriptgen/channels.ts';
import { cueAfterPicking, musicStyleOfCue } from '../../scriptgen/music.ts';
import { nicheSetupOf, typesForNiche, type TopicType } from '../../scriptgen/topics.ts';
import { shrinkPicture } from './StylePicture';
import { Field } from './ui';
import type { Library } from './useLibrary';

/** The open project, as far as a channel can take things from it. */
export type ChannelProject = { name: string; state: { storyBible: Pick<StoryBible, 'narratorVoice'>; references: ReferenceItem[] } };

/** The first page of a new channel: four starting points, or an empty one. */
export const ChannelStartPage: React.FC<{ onBack: () => void; onStart: (start: ChannelStart | null) => void }> = ({ onBack, onStart }) => (
  <div className="sg-page" data-testid="channel-start-page">
    <ActionBar title="New channel" hint="Start from one of these and change what you want, or start empty. Nothing is saved until you press Save.">
      <button type="button" className="app-button app-secondary" onClick={onBack}>Back to topics</button>
    </ActionBar>
    <div className="sg-grid">
      {CHANNEL_STARTS.map((start) => (
        <section key={start.id} className="sg-card" style={{ alignContent: 'start' }} aria-label={start.title}>
          <h3>{start.title}</h3>
          <p>{start.summary}</p>
          {start.note && <p className="sg-hint">{start.note}</p>}
          <div className="sg-actions"><button type="button" className="app-button app-primary" aria-label={`Start from ${start.title}`} onClick={() => onStart(start)}>Start from this</button></div>
        </section>
      ))}
      <section className="sg-card" style={{ alignContent: 'start' }} aria-label="Empty channel">
        <h3>Empty channel</h3>
        <p>Fill in everything yourself. What you leave empty follows the niche.</p>
        <div className="sg-actions"><button type="button" className="app-button app-secondary" onClick={() => onStart(null)}>Start empty</button></div>
      </section>
    </div>
  </div>
);

/** A picture from the project or a file, made small. The project's picture may be a file the page cannot draw directly, so it is read first. */
const smallPicture = async (url: string): Promise<string> => {
  if (url.startsWith('data:')) return shrinkPicture(url);
  const blob = await (await fetch(url)).blob();
  return shrinkPicture(new File([blob], 'picture', { type: blob.type || 'image/png' }));
};

const CharacterCard: React.FC<{ character: ChannelCharacter; number: number; onChange: (patch: Partial<ChannelCharacter>) => void; onRemove: () => void }> = ({ character, number, onChange, onRemove }) => {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try { onChange({ picture: await shrinkPicture(file) }); } catch (problem) { setError(problem instanceof Error ? problem.message : String(problem)); }
  };
  return (
    <div className="sg-card" role="group" aria-label={character.name || `Character ${number}`}>
      <Field label="Name"><input className="sg-input" value={character.name} onChange={(event) => onChange({ name: event.target.value })} /></Field>
      <Field label="Looks and character" hint="The same few words go into every film.">
        <textarea className="sg-input sg-textarea" rows={3} value={character.description} placeholder="a small brown squirrel with a red scarf, curious and kind" onChange={(event) => onChange({ description: event.target.value })} />
      </Field>
      <div className="sg-picture sg-picture--compact">
        {character.picture ? <img className="sg-picture__img" src={character.picture} alt={`Reference picture of ${character.name || `character ${number}`}`} /> : <span className="sg-picture__empty">No picture (optional)</span>}
        <div className="sg-picture__buttons">
          <button type="button" className="app-button app-secondary" onClick={() => input.current?.click()}>{character.picture ? 'Change picture' : 'Add picture'}</button>
          {character.picture && <button type="button" className="app-button app-secondary" onClick={() => onChange({ picture: undefined })}>Remove picture</button>}
          <button type="button" className="app-button app-secondary" onClick={onRemove}>Remove character</button>
          <input ref={input} type="file" accept="image/*" hidden aria-label={`Picture file for ${character.name || `character ${number}`}`} onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ''; }} />
        </div>
        {error && <span className="sg-hint sg-picture__error" role="alert">{error}</span>}
      </div>
    </div>
  );
};

type EditProps = {
  initial: Channel;
  isNew: boolean;
  /** The note of the starting point it was copied from. */
  note?: string;
  channels: Channel[];
  library: Library;
  topicTypes: TopicType[];
  project?: ChannelProject | null;
  onSave: (channel: Channel) => Promise<void>;
  onDelete: () => Promise<void>;
  onBack: () => void;
};

/** Everything a channel keeps, on one page. */
export const ChannelEditPage: React.FC<EditProps> = ({ initial, isNew, note, channels, library, topicTypes, project, onSave, onDelete, onBack }) => {
  const [draft, setDraft] = useState<Channel>(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [voices, setVoices] = useState<EdgeVoice[]>([]);
  const [voiceNote, setVoiceNote] = useState('');
  const patch = (change: Partial<Channel>) => { setDraft((current) => ({ ...current, ...change })); setError(''); };
  const changed = isNew || JSON.stringify(draft) !== JSON.stringify(initial);

  useEffect(() => {
    let alive = true;
    fetchEdgeVoices().then((all) => { if (alive) setVoices(all); }).catch((problem: unknown) => { if (alive) setVoiceNote(problem instanceof Error ? problem.message : String(problem)); });
    return () => { alive = false; };
  }, []);

  const setup = useMemo(() => nicheSetupOf(library.settings, draft.niche), [library.settings, draft.niche]);
  const types = useMemo(() => typesForNiche(topicTypes, draft.niche), [topicTypes, draft.niche]);
  const code = languageCode(draft.language);
  const shownVoices = useMemo(() => (code ? voices.filter((voice) => voice.locale.toLowerCase().startsWith(`${code}-`)) : voices), [voices, code]);
  const profile = narratorOwnProfile(draft.narrator);
  const edgeName = profile?.engine === 'edge' ? profile.voice : '';
  const wrongLanguage = Boolean(edgeName && code && !edgeName.toLowerCase().startsWith(`${code}-`));
  const musicId = musicStyleOfCue(library.music, draft.music) ?? '';
  const projectPeople = (project?.state.references ?? []).filter((reference) => reference.type === 'character' && reference.name.trim() && !reference.voiceOnly
    && !draft.characters.some((entry) => entry.name.trim().toLowerCase() === reference.name.trim().toLowerCase()));
  const projectVoice = (() => {
    const narrator = project?.state.storyBible.narratorVoice;
    if (!narrator) return undefined;
    return narrator.characterId ? project?.state.references.find((reference) => reference.id === narrator.characterId)?.voiceProfile : narratorOwnProfile(narrator);
  })();

  const changeCharacter = (at: number, change: Partial<ChannelCharacter>) => setDraft((current) => ({ ...current, characters: current.characters.map((entry, index) => (index === at ? { ...entry, ...change } : entry)) }));
  const takeCharacter = async (id: string) => {
    const reference = projectPeople.find((entry) => entry.id === id);
    if (!reference) return;
    let picture: string | undefined;
    setMessage('');
    if (reference.imageUrl) {
      try { picture = await smallPicture(reference.imageUrl); } catch { setMessage(`The picture of ${reference.name} could not be read. Add it from a file.`); }
    }
    setDraft((current) => (current.characters.length >= MAX_CHANNEL_CHARACTERS ? current : { ...current, characters: [...current.characters, { name: reference.name, description: (reference.description || reference.prompt || '').slice(0, 600), ...(picture ? { picture } : {}) }] }));
  };

  const save = async () => {
    const problems = channelProblems(draft, channels);
    if (problems.length) { setError(problems.join(' ')); return; }
    setSaving(true);
    try { await onSave(draft); } catch (problem) { setError(problem instanceof Error ? problem.message : String(problem)); setSaving(false); }
  };
  const back = async () => {
    if (changed && !await confirmAction('Leave without saving this channel? What you changed is lost.', { title: 'Leave the channel', confirmLabel: 'Leave' })) return;
    onBack();
  };

  const select = (key: 'productionFormat' | 'aspectRatio' | 'onScreenText' | 'narratorSetup' | 'narratorVoice', label: string, options: string[], hint?: string) => (
    <Field label={label} hint={hint}>
      <select className="sg-input" value={draft[key]} onChange={(event) => patch({ [key]: event.target.value })}>
        <option value="">Same as the niche ({setup[key]})</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </Field>
  );

  return (
    <div className="sg-page" data-testid="channel-edit-page">
      <ActionBar title={isNew ? 'New channel' : `Channel: ${initial.name}`} hint="Every new film of this channel starts with these choices. You can still change each film.">
        <button type="button" className="app-button app-secondary" onClick={() => { void back(); }}>Back to topics</button>
        {!isNew && <button type="button" className="app-button app-secondary" onClick={() => { void onDelete(); }}>Delete channel</button>}
        <button type="button" className="app-button app-primary" disabled={!changed || saving} onClick={() => { void save(); }}>{saving ? 'Saving…' : 'Save channel'}</button>
      </ActionBar>
      {error && <p className="sg-warning" role="alert">{error}</p>}
      {note && <p className="sg-notice">{note}</p>}

      <section className="sg-card" aria-label="About the channel">
        <h3>About the channel</h3>
        <div className="sg-grid sg-grid--brief">
          <Field label="Channel name"><input className="sg-input" value={draft.name} onChange={(event) => patch({ name: event.target.value })} /></Field>
          <Field label="Language" hint="Language and script, for example Hindi in Devanagari.">
            <input className="sg-input" list="channel-languages" value={draft.language} onChange={(event) => patch({ language: event.target.value })} />
          </Field>
          <datalist id="channel-languages">{['English', 'Hindi in Devanagari', 'Gujarati in Gujarati script'].map((entry) => <option key={entry} value={entry} />)}</datalist>
          <Field label="Niche" hint="The topics and the rules come from it.">
            <select className="sg-input" value={draft.niche} onChange={(event) => patch({ niche: event.target.value, typeIds: [] })}>
              {!library.niches.some((entry) => entry.id === draft.niche) && <option value={draft.niche}>{draft.niche}</option>}
              {library.niches.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </Field>
          <Field label="What the channel is about" wide hint="The text model reads this when you ask it for new topics.">
            <textarea className="sg-input sg-textarea" rows={3} value={draft.about} onChange={(event) => patch({ about: event.target.value })} />
          </Field>
          <Field label="Audience" wide><input className="sg-input" value={draft.audience} placeholder={setup.audience} onChange={(event) => patch({ audience: event.target.value })} /></Field>
        </div>
        <fieldset className="sg-field">
          <legend className="sg-field__label">Types of film ({draft.typeIds.length || 'all'})</legend>
          <span className="sg-hint">Tick the types this channel makes. With none ticked, topics come from every type.</span>
          <div className="sg-chips">
            {types.map((type) => (
              <label key={type.id} className="sg-chip"><input type="checkbox" checked={draft.typeIds.includes(type.id)} onChange={(event) => patch({ typeIds: event.target.checked ? [...draft.typeIds, type.id] : draft.typeIds.filter((id) => id !== type.id) })} /> {type.name}</label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="sg-card" aria-label="Film and look">
        <h3>Film and look</h3>
        <div className="sg-grid sg-grid--brief">
          <Field label="Length (seconds)"><input className="sg-input" inputMode="numeric" value={draft.lengthSeconds} placeholder={`Same as the niche (${setup.lengthSeconds})`} onChange={(event) => patch({ lengthSeconds: event.target.value })} /></Field>
          <Field label="Seconds per shot"><input className="sg-input" inputMode="numeric" value={draft.secondsPerShot} placeholder={`Same as the niche (${setup.secondsPerShot})`} onChange={(event) => patch({ secondsPerShot: event.target.value })} /></Field>
          {select('aspectRatio', 'Shape', ASPECT_RATIOS, '16:9 is wide, 9:16 is for Shorts and Reels.')}
          {select('productionFormat', 'Format', PRODUCTION_FORMATS)}
          <Field label="Style" hint="From your Library.">
            <select className="sg-input" value={draft.styleId} onChange={(event) => patch({ styleId: event.target.value })}>
              <option value="">Choose for each film</option>
              {draft.styleId && !library.styles.some((entry) => entry.id === draft.styleId) && <option value={draft.styleId}>{draft.styleId} (not in the Library)</option>}
              {library.styles.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </Field>
          <Field label="Tone" hint="Three words at most."><input className="sg-input" value={draft.tone} placeholder={setup.tone} onChange={(event) => patch({ tone: event.target.value })} /></Field>
          <Field label="More words about the look" wide hint="Added to the style, for example your channel colours. Leave empty when the style says enough.">
            <input className="sg-input" value={draft.look} onChange={(event) => patch({ look: event.target.value })} />
          </Field>
        </div>
      </section>

      <section className="sg-card" aria-label="Voice, music and captions">
        <h3>Voice, music and captions</h3>
        <div className="sg-grid sg-grid--brief">
          {select('narratorSetup', 'Who speaks', NARRATOR_SETUPS)}
          {select('narratorVoice', 'Kind of narrator voice', NARRATOR_VOICES)}
          <Field label="Exact narrator voice" hint={voiceNote || 'The free Edge voices. The project uses this voice when you import a film.'}>
            <select className="sg-input" value={profile ? (edgeName || '__other__') : ''} onChange={(event) => {
              const name = event.target.value;
              if (name === '__other__') return;
              patch({ narrator: name ? narratorFromProfile(lockVoice({ engine: 'edge', voice: name, rate: 0, pitch: 0, volume: 0 })) : undefined });
            }}>
              <option value="">Choose for each film</option>
              {profile && !edgeName && <option value="__other__">{describeProfile(profile)}</option>}
              {edgeName && !shownVoices.some((voice) => voice.name === edgeName) && profile && <option value={edgeName}>{describeProfile(profile)}</option>}
              {shownVoices.map((voice) => <option key={voice.name} value={voice.name}>{voice.friendlyName || voice.name} ({voice.gender})</option>)}
            </select>
          </Field>
          <Field label="Music style" hint="Fills the next box with its words. You can change them.">
            <select className="sg-input" value={musicId} onChange={(event) => patch({ music: event.target.value ? cueAfterPicking(library.music, event.target.value, draft.music) : '' })}>
              <option value="">{musicId ? 'No music style' : draft.music ? 'My own words' : 'Choose for each film'}</option>
              {library.music.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </Field>
          <Field label="Music in words"><input className="sg-input" value={draft.music} placeholder="soft flute, slow, warm, no vocals" onChange={(event) => patch({ music: event.target.value })} /></Field>
          {select('onScreenText', 'Text in the picture', ON_SCREEN_TEXT)}
          <Field label="Caption look" hint="Reel Maker uses it by itself. For a full film, choose the same look on the Export page.">
            <select className="sg-input" disabled={!draft.captionsOn} value={draft.captionStyleId} onChange={(event) => patch({ captionStyleId: event.target.value })}>
              <option value="">Choose for each film</option>
              {CAPTION_STYLES.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </Field>
        </div>
        {wrongLanguage && <p className="sg-warning" role="status">The chosen voice does not speak {draft.language}. Choose another voice.</p>}
        <div className="sg-actions">
          <label className="sg-chip"><input type="checkbox" checked={draft.captionsOn} onChange={(event) => patch({ captionsOn: event.target.checked })} /> Show captions</label>
          {projectVoice && <button type="button" className="app-button app-secondary" onClick={() => patch({ narrator: narratorFromProfile(projectVoice) })}>Use the narrator of "{project?.name}" ({describeProfile(projectVoice)})</button>}
        </div>
      </section>

      <section className="sg-card" aria-label="Characters">
        <h3>Characters that return ({draft.characters.length})</h3>
        <p className="sg-hint">They go into every new film. When you import a film, a character without a picture gets the picture you add here.</p>
        {draft.characters.length > 0 && (
          <div className="sg-grid">
            {draft.characters.map((character, index) => <CharacterCard key={index} number={index + 1} character={character} onChange={(change) => { changeCharacter(index, change); setError(''); }} onRemove={() => patch({ characters: draft.characters.filter((_, at) => at !== index) })} />)}
          </div>
        )}
        {message && <p className="sg-warning" role="alert">{message}</p>}
        {draft.characters.length < MAX_CHANNEL_CHARACTERS ? (
          <div className="sg-actions">
            <button type="button" className="app-button app-secondary" onClick={() => patch({ characters: [...draft.characters, { name: '', description: '' }] })}>Add a character</button>
            {projectPeople.map((reference) => <button key={reference.id} type="button" className="app-button app-secondary" title={`Copy the name, description and picture from "${project?.name}"`} onClick={() => { void takeCharacter(reference.id); }}>Take {reference.name} from the open project</button>)}
          </div>
        ) : <p className="sg-hint">A channel keeps up to {MAX_CHANNEL_CHARACTERS} characters.</p>}
      </section>

      <section className="sg-card" aria-label="Rules and YouTube">
        <h3>Rules and YouTube</h3>
        <div className="sg-grid sg-grid--brief">
          <Field label="Always keep out" wide><textarea className="sg-input sg-textarea" rows={2} value={draft.mustAvoid} onChange={(event) => patch({ mustAvoid: event.target.value })} /></Field>
          <Field label="Sources to use first" wide><textarea className="sg-input sg-textarea" rows={2} value={draft.preferredSources} onChange={(event) => patch({ preferredSources: event.target.value })} /></Field>
        </div>
        <div className="sg-actions">
          <label className="sg-chip"><input type="checkbox" checked={draft.youtube} onChange={(event) => patch({ youtube: event.target.checked })} /> Prepare the YouTube title, description and tags</label>
          <label className="sg-chip"><input type="checkbox" checked={draft.madeForKids} onChange={(event) => patch({ madeForKids: event.target.checked })} /> Made for kids</label>
        </div>
        {draft.madeForKids && <p className="sg-hint">The YouTube details say "made for kids: yes". {draft.youtube ? '' : 'They are only written when the box before it is ticked. '}Check this setting again when you upload.</p>}
        {(draft.usedTopics.length > 0 || draft.hiddenTopics.length > 0) && (
          <div className="sg-actions">
            <span className="sg-hint">{draft.usedTopics.length} topic{draft.usedTopics.length === 1 ? '' : 's'} used, {draft.hiddenTopics.length} marked "Not for me".</span>
            {draft.usedTopics.length > 0 && <button type="button" className="app-button app-secondary" onClick={() => patch({ usedTopics: [] })}>Suggest used topics again</button>}
            {draft.hiddenTopics.length > 0 && <button type="button" className="app-button app-secondary" onClick={() => patch({ hiddenTopics: [] })}>Suggest "Not for me" topics again</button>}
          </div>
        )}
      </section>
    </div>
  );
};

export default ChannelEditPage;
