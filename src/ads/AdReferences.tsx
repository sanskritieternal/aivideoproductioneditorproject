/** The pictures of an ad set: product, presenters, place and other things, each with its @image name. */
import React, { useState } from 'react';
import LikenessConsentCard from '../components/LikenessConsentCard';
import { PriceLine } from '../components/PriceLine';
import { checkLikeness } from '../services/aiChange';
import { loadPlainPictureModel, plainPictureModels, savePlainPictureModel } from '../services/plainPicture';
import { imageTag, newAdId, removeReference } from './adRules';
import { drawReference, forgetPerson, keepPerson, shrinkPicture, useAds } from './adStore';
import type { AdReference, AdReferenceKind, AdSet } from './adTypes';

export const KINDS: Array<{ id: AdReferenceKind; name: string }> = [{ id: 'product', name: 'Product' }, { id: 'presenter', name: 'Presenter' }, { id: 'place', name: 'Place' }, { id: 'other', name: 'Other thing' }];
const MAX_REFERENCES = 12;

type Props = { set: AdSet; busy: boolean; change: (next: (set: AdSet) => AdSet) => void; run: (label: string, work: () => Promise<void>) => Promise<void> };
export const AdReferences: React.FC<Props> = ({ set, busy, change, run }) => {
  const { people } = useAds();
  const missing = KINDS.find((kind) => kind.id !== 'other' && !set.references.some((reference) => reference.kind === kind.id))?.id;
  const [open, setOpen] = useState(!set.references.length);
  const [kind, setKind] = useState<AdReferenceKind>(missing ?? 'presenter');
  const [name, setName] = useState('');
  const [words, setWords] = useState('');
  const [modelId, setModelId] = useState(loadPlainPictureModel);
  const models = plainPictureModels();
  const model = models.find((entry) => entry.id === modelId) ?? models[0];
  const add = (reference: AdReference) => {
    // Two pictures with one name would be the same thing for the video model.
    change((now) => { let free = reference.name; for (let i = 2; now.references.some((entry) => entry.name === free); i += 1) free = `${reference.name} ${i}`; return { ...now, references: [...now.references, { ...reference, name: free }], product: now.product || (reference.kind === 'product' ? free : '') }; });
    setName(''); setWords(''); setOpen(false);
    if (reference.kind === 'product') setKind('presenter'); else if (reference.kind === 'presenter') setKind('place');
  };
  const title = name.trim() || (kind === 'product' && set.product.trim()) || '';
  const single = (kind === 'product' || kind === 'place') && set.references.some((reference) => reference.kind === kind);
  return (
    <section className="app-panel grid items-start gap-2 p-3 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-4 xl:col-span-1 xl:grid-cols-1" aria-label="References">
      <h2 className="col-span-full text-sm font-semibold text-fg">References</h2>
      {set.references.map((reference) => {
        const kept = people.some((entry) => entry.id === reference.id);
        const answered = reference.kind !== 'presenter' || checkLikeness(reference.who, reference.person ?? '').ok;
        return (
          <article key={reference.id} className="flex flex-col gap-2 rounded-md border border-line p-2" aria-label={reference.name}>
            <div className="flex gap-2">
              <img src={reference.url} alt={reference.name} className="h-20 w-16 shrink-0 rounded object-cover" />
              <div className="min-w-0 flex-1 text-xs text-fg-muted"><strong className="font-mono text-fg">{imageTag(set, reference.id)}</strong><span className="block truncate text-fg">{reference.name}</span><span>{KINDS.find((entry) => entry.id === reference.kind)?.name}{reference.kind === 'presenter' && reference.who === 'synthetic' ? ', AI-made' : ''}</span></div>
            </div>
            {reference.kind === 'presenter' && (
              <details open={!answered} className="text-xs text-fg-muted"><summary className="cursor-pointer">{answered ? 'Who this is: answered' : 'Say who this is'}</summary>
                <LikenessConsentCard answer={reference.who ?? ''} person={reference.person ?? ''} onAnswer={(who) => change((now) => ({ ...now, references: now.references.map((entry) => (entry.id === reference.id ? { ...entry, who } : entry)) }))} onPerson={(person) => change((now) => ({ ...now, references: now.references.map((entry) => (entry.id === reference.id ? { ...entry, person } : entry)) }))} />
              </details>
            )}
            <div className="flex flex-wrap gap-1">
              {reference.kind === 'presenter' && answered && <button type="button" className="app-button app-ghost text-xs" onClick={() => void run('', () => (kept ? forgetPerson(reference.id) : keepPerson(reference)))}>{kept ? 'Kept. Forget' : 'Keep for other ads'}</button>}
              <button type="button" className="app-button app-ghost text-xs" disabled={busy} aria-label={`Remove ${reference.name}`} onClick={() => change((now) => removeReference(now, reference.id))}>Remove</button>
            </div>
          </article>
        );
      })}
      {!open ? <button type="button" className="app-button app-secondary text-xs" disabled={set.references.length >= MAX_REFERENCES} onClick={() => setOpen(true)}>Add reference</button> : (
        <div className="flex flex-col gap-2 rounded-md border border-line p-2 text-xs text-fg-muted" data-testid="ads-add-reference">
          <label className="flex flex-col gap-1">What it is<select className="app-select" value={kind} onChange={(e) => setKind(e.target.value as AdReferenceKind)}>{KINDS.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
          {single ? <p className="text-warn">An ad has one {kind}. Remove the old one first.</p> : <>
            <label className="flex flex-col gap-1">Name<input className="app-input" value={name} maxLength={40} placeholder={kind === 'presenter' ? 'Asha' : kind === 'place' ? 'Morning kitchen' : 'Copper bottle'} onChange={(e) => setName(e.target.value)} /></label>
            <label className={`app-button app-secondary text-xs ${title ? 'cursor-pointer' : 'opacity-50'}`}>Use a picture file<input type="file" accept="image/*" className="sr-only" disabled={!title || busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void run('Preparing the picture…', async () => { const url = URL.createObjectURL(file); try { add({ id: newAdId('r'), kind, name: title, url: await shrinkPicture(url) }); } finally { URL.revokeObjectURL(url); } }); }} /></label>
            {kind !== 'product' && <>
              <label className="flex flex-col gap-1">Or draw it from words<textarea className="app-input" rows={2} value={words} maxLength={500} placeholder={kind === 'presenter' ? 'Woman of about 30, green kurta, friendly' : 'Bright kitchen with plants'} onChange={(e) => setWords(e.target.value)} /></label>
              <label className="flex flex-col gap-1">Picture model<select className="app-select" value={model.id} onChange={(e) => { setModelId(e.target.value); savePlainPictureModel(e.target.value); }}>{models.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></label>
              <button type="button" className="app-button app-secondary text-xs" disabled={busy || !title || !words.trim()} onClick={() => void run('Drawing the picture…', async () => add({ id: newAdId('r'), kind, name: title, url: await drawReference(kind, words, model.id, set.aspect), ...(kind === 'presenter' ? { who: 'synthetic' as const } : {}) }))}>Draw it</button>
              <PriceLine ask={model.price} />
            </>}
            {kind === 'presenter' && people.filter((person) => !set.references.some((entry) => entry.id === person.id)).map((person) => <button key={person.id} type="button" className="flex items-center gap-2 rounded-md border border-line p-1 text-left text-fg" onClick={() => add(person)}><img src={person.url} alt="" className="h-10 w-8 rounded object-cover" />Use {person.name}</button>)}
          </>}
          {set.references.length > 0 && <button type="button" className="app-button app-ghost text-xs" onClick={() => setOpen(false)}>Close</button>}
        </div>
      )}
    </section>
  );
};
