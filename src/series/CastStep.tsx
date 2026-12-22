/** Step 2: one cast and one world for the whole series, with looks and the fixed words of each look. */
import React, { useRef, useState } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { fileToBase64, getBase64FromUrl } from '../utils/helpers';
import { changeMember, newLook, newMember, removeMember, takeCast } from './series';
import type { StepProps } from './SeriesBuilder';
import { Field, Panel } from './seriesUi';
import type { CastKind, CastMember, LockPart } from './types';

const KINDS: Array<{ id: CastKind; add: string; group: string }> = [{ id: 'character', add: 'Add a person', group: 'People' }, { id: 'place', add: 'Add a place', group: 'Places' }, { id: 'prop', add: 'Add a thing', group: 'Things' }];
const PARTS: Record<CastKind, Array<{ id: LockPart; label: string; example: string }>> = {
  character: [{ id: 'clothes', label: 'Clothes, fixed words', example: 'red cotton saree with a thin gold border' }, { id: 'hair', label: 'Hair, fixed words', example: 'one long loose braid over the right shoulder' }, { id: 'props', label: 'What they carry or wear, fixed words', example: 'green glass bangles on the left wrist' }],
  place: [{ id: 'place', label: 'Look of the place, fixed words', example: 'blue tiled counter, brass scales on the left, one bare bulb' }],
  prop: [{ id: 'place', label: 'Look of the thing, fixed words', example: 'silver necklace with one green stone' }],
};

/** A picture from a project is copied into the series, so it still shows when that project is moved. */
const copied = async (url: string | undefined): Promise<string | undefined> => {
  if (!url || url.startsWith('data:')) return url;
  try { const { base64, mimeType } = await getBase64FromUrl(url); return `data:${mimeType};base64,${base64}`; } catch { return undefined; }
};

const MemberCard: React.FC<{ member: CastMember; change: StepProps['change'] }> = ({ member, change }) => {
  const input = useRef<HTMLInputElement>(null);
  const set = (next: Partial<CastMember>) => { void change((series) => changeMember(series, member.id, next)); };
  const setLook = (lookId: string, next: Partial<CastMember['looks'][number]>) => { void change((series) => ({ ...series, cast: series.cast.map((entry) => (entry.id === member.id ? { ...entry, looks: entry.looks.map((look) => (look.id === lookId ? { ...look, ...next } : look)) } : entry)) })); };
  const setVoice = (next: Partial<NonNullable<CastMember['voice']>>) => { void change((series) => ({ ...series, cast: series.cast.map((entry) => (entry.id === member.id ? { ...entry, voice: { ...entry.voice, ...next } } : entry)) })); };
  const picture = async (file: File | undefined) => { if (file) set({ imageUrl: `data:${file.type || 'image/png'};base64,${await fileToBase64(file)}` }); };
  return (
    <details className="rounded-lg border border-line bg-surface p-3">
      <summary className="flex cursor-pointer items-center gap-3 text-sm font-semibold text-fg">
        {member.imageUrl && <img src={member.imageUrl} alt="" className="h-10 w-10 rounded-md object-cover" />}
        <span className="min-w-0 break-words">{member.name}</span>
        <span className="text-xs font-normal text-fg-muted">{member.looks.map((look) => look.name).join(', ')}</span>
      </summary>
      <div className="mt-3 space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Name, written as in the script" value={member.name} onSave={(name) => { if (name.trim()) set({ name: name.trim() }); }} />
          <div className="flex flex-wrap items-end gap-2">
            <button type="button" className="app-button app-secondary" onClick={() => input.current?.click()}>{member.imageUrl ? 'Change the picture' : member.kind === 'character' ? 'Choose a face picture' : 'Choose a picture'}</button>
            {member.imageUrl && <button type="button" className="app-button app-quiet" onClick={() => set({ imageUrl: undefined })}>Take it out</button>}
            <input ref={input} type="file" accept="image/*" className="hidden" aria-label={`Picture of ${member.name}`} onChange={(event) => { void picture(event.target.files?.[0]); event.target.value = ''; }} />
          </div>
          <Field label={member.kind === 'character' ? 'Face, age and body' : 'What it is'} rows={2} value={member.description} onSave={(description) => set({ description })} />
          <Field label="True in the whole story (not sent to picture models)" rows={2} value={member.facts ?? ''} onSave={(facts) => set({ facts })} />
        </div>
        {member.kind === 'character' && (
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-xs text-fg-muted"><span className="mb-1 block">Voice</span><select className="app-select w-full text-sm" value={member.voice?.voiceType ?? ''} onChange={(event) => setVoice({ voiceType: (event.target.value || undefined) as NonNullable<CastMember['voice']>['voiceType'] })}><option value="">Not set</option><option value="woman">Woman</option><option value="man">Man</option><option value="girl">Girl</option><option value="boy">Boy</option></select></label>
            <Field label="How they speak" value={member.voice?.voiceNotes ?? ''} onSave={(voiceNotes) => setVoice({ voiceNotes })} hint={member.voice?.voiceProfile || member.voice?.elevenLabsVoiceId ? 'A locked voice from Project work is kept with this person.' : undefined} />
          </div>
        )}
        {member.looks.map((look, index) => (
          <fieldset key={look.id} className="space-y-2 rounded-lg border border-line p-3">
            <legend className="px-1 text-xs text-fg-muted">{index === 0 ? 'First look (used when nothing else is chosen)' : 'Look'}</legend>
            <Field label="Name of the look" value={look.name} onSave={(name) => { if (name.trim()) setLook(look.id, { name: name.trim() }); }} />
            {PARTS[member.kind].map((part) => <Field key={part.id} label={part.label} placeholder={`Example: ${part.example}`} value={look[part.id] ?? ''} onSave={(value) => setLook(look.id, { [part.id]: value.trim() || undefined })} />)}
            {member.looks.length > 1 && <button type="button" className="app-button app-quiet" onClick={() => { void change((series) => ({ ...changeMember(series, member.id, { looks: series.cast.find((entry) => entry.id === member.id)!.looks.filter((entry) => entry.id !== look.id) }), seasons: series.seasons.map((season) => ({ ...season, episodes: season.episodes.map((episode) => ({ ...episode, looks: episode.looks.filter((entry) => entry.lookId !== look.id) })) })) })); }}>Take out this look</button>}
          </fieldset>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="app-button app-secondary" onClick={() => { void change((series) => ({ ...series, cast: series.cast.map((entry) => (entry.id === member.id ? { ...entry, looks: [...entry.looks, newLook(member.kind === 'character' ? 'Injured' : member.kind === 'place' ? 'At night' : 'Broken')] } : entry)) })); }}>Add a look</button>
          <button type="button" className="app-button app-quiet text-danger" onClick={() => { void confirmAction(`Take ${member.name} out of the series? The looks and fixed words are deleted. Projects already made keep them.`, { confirmLabel: 'Take out', danger: true }).then((yes) => { if (yes) void change((series) => removeMember(series, member.id)); }); }}>Take out {member.name}</button>
        </div>
      </div>
    </details>
  );
};

export const CastStep: React.FC<StepProps> = ({ series, change, references, storyBible }) => {
  const [taking, setTaking] = useState(false);
  const take = async () => {
    setTaking(true);
    try {
      const usable = references.filter((reference) => ['character', 'environment', 'prop', 'product'].includes(reference.type) && reference.name?.trim());
      const withPictures = await Promise.all(usable.map(async (reference) => ({ ...reference, imageUrl: (await copied(reference.imageUrl)) ?? '' })));
      let result = { added: 0, filled: 0 };
      await change((entry) => { const taken = takeCast(entry, withPictures); result = taken; return { ...taken.series, style: taken.series.style || storyBible.selectedStyle || undefined }; });
      const lost = usable.filter((reference, index) => reference.imageUrl && !withPictures[index].imageUrl).length;
      notify(`${result.added} added, ${result.filled} completed. Nothing that was already in the series was replaced.${lost ? ` ${lost} ${lost === 1 ? 'picture' : 'pictures'} could not be read.` : ''}`, { tone: lost ? 'warning' : 'success' });
    } finally { setTaking(false); }
  };
  return (
    <div className="space-y-4">
      <Panel title="World" end={<button type="button" className="app-button app-secondary" disabled={taking || !references.length} onClick={() => { void take(); }}>{taking ? 'Copying...' : 'Take cast from the open project'}</button>}>
        <Field label="Where and when the series plays, and what is true there" rows={3} value={series.world} onSave={(world) => { void change((entry) => ({ ...entry, world })); }} />
        <p className="text-xs text-fg-muted">Fixed words go into every picture and video prompt exactly as you write them. Write them in English for the best result with most models.{series.style ? ` Art style: ${series.style}.` : ''}</p>
      </Panel>
      {KINDS.map((kind) => (
        <Panel key={kind.id} title={kind.group} end={<button type="button" className="app-button app-secondary" onClick={() => { void change((entry) => ({ ...entry, cast: [...entry.cast, newMember(kind.id, `New ${kind.id === 'character' ? 'person' : kind.id === 'place' ? 'place' : 'thing'} ${entry.cast.filter((member) => member.kind === kind.id).length + 1}`)] })); }}>{kind.add}</button>}>
          {series.cast.filter((member) => member.kind === kind.id).map((member) => <MemberCard key={member.id} member={member} change={change} />)}
          {!series.cast.some((member) => member.kind === kind.id) && <p className="text-xs text-fg-muted">None yet.</p>}
        </Panel>
      ))}
    </div>
  );
};
