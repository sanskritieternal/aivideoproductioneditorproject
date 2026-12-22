/** UGC ad studio (plan 103, ADD-06), a part of Reel Maker: one product, several short ads to test. Every claim is confirmed before anything is made. */
import React, { useEffect, useMemo, useState } from 'react';
import type { StudioToolProps } from '../workspaces/studioToolsRegistry';
import { PriceLine } from '../components/PriceLine';
import { confirmAction } from '../services/appDialogs';
import { priceText, UNKNOWN_PRICE } from '../services/priceLine';
import { loadReferenceVideoModel, referenceVideoModels, saveReferenceVideoModel } from '../services/referenceVideo';
import { textRoute } from '../clipping/clippingApp';
import { brandTextRules } from '../services/brandIdentity';
import { useActiveBrandKit } from '../services/brandKitStore';
import { MOTION_LANGUAGES } from '../motion/motionLanguages';
import { readSite } from '../reel/adSession';
import { fetchPage } from '../reel/readPage';
import { AD_FORMATS, MAX_HOOKS, addHooks, addScripts, adKey, adLabel, adProblems, adsToMake, buildHooksPrompt, buildScriptsPrompt, chosenAds, claimsOf, confirmClaim, formatName, keptAction, newAdId, newAdSet, removeClaim, removeHook, scriptKey, shownAction, spokenText, splitAd, wordCount, wordLimit } from './adRules';
import { AdReferences } from './AdReferences';
import { addSet, askAdText, changeSet, clearRun, deleteSet, loadAds, modelOf, promptFor, startRun, stopRun, useAds } from './adStore';
import type { AdSet } from './adTypes';

const say = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const ScriptBox: React.FC<{ set: AdSet; ad: string; change: (next: (set: AdSet) => AdSet) => void }> = ({ set, ad, change }) => {
  const key = scriptKey(ad);
  const script = set.scripts[key] ?? { action: '', rest: '' };
  const [action, setAction] = useState(() => shownAction(set, ad, script.action));
  const words = wordCount(spokenText(set, ad));
  const most = wordLimit(set);
  const put = (patch: Partial<typeof script>) => change((now) => ({ ...now, scripts: { ...now.scripts, [key]: { ...(now.scripts[key] ?? { action: '', rest: '' }), ...patch } } }));
  return (
    <div className="flex flex-col gap-2 text-xs text-fg-muted">
      <label className="flex flex-col gap-1">What happens, with the pictures as @image1, @image2<textarea className="app-input" rows={3} maxLength={700} value={action} onChange={(e) => { setAction(e.target.value); put({ action: keptAction(set, ad, e.target.value) }); }} /></label>
      <p>They say: <span className="text-fg">“{set.hooks.find((hook) => hook.id === splitAd(ad).hook)?.text}”</span></p>
      <label className="flex flex-col gap-1">Then they say<textarea className="app-input" rows={3} maxLength={700} value={script.rest} onChange={(e) => put({ rest: e.target.value })} /></label>
      <p className={words > most * 1.15 ? 'text-warn' : ''}>{words} words. About {most} fit in {set.seconds} s.</p>
    </div>
  );
};

export const AdStudio: React.FC<Pick<StudioToolProps, 'onAddGeneratedMedia' | 'onAddToTimeline'>> = ({ onAddGeneratedMedia, onAddToTimeline }) => {
  const { sets, run: adRun, error: storeError } = useAds();
  const [id, setId] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [address, setAddress] = useState('');
  const [chosen, setChosen] = useState('');
  const kit = useActiveBrandKit();
  const ask = (prompt: string) => askAdText(kit ? `${prompt}\n\nThe voice of the brand (this is style, not facts about the product):\n${brandTextRules(kit.name, kit.identity)}` : prompt);
  useEffect(() => { void loadAds(); }, []);
  const set = sets?.find((entry) => entry.id === id) ?? null;
  const work = async (label: string, job: () => Promise<void>) => { if (busy) return; setBusy(label || 'Saving…'); setError(''); try { await job(); } catch (e) { setError(say(e)); } finally { setBusy(''); } };
  const route = textRoute();
  const models = referenceVideoModels();
  const model = set ? modelOf(set, loadReferenceVideoModel()) : models[0];
  const problems = useMemo(() => (set ? adProblems(set, model) : []), [set, model.id]);
  const claims = useMemo(() => (set ? claimsOf(set) : []), [set]);

  if (!set) {
    return (
      <div className="flex flex-col gap-3" data-testid="ad-studio">
        <header className="flex flex-wrap items-center gap-3"><div className="min-w-0 flex-1"><h1 className="text-base font-semibold text-fg">UGC ad studio</h1><p className="text-xs text-fg-muted">One product, several short ads to test. You confirm every claim before an ad is made.</p></div><button type="button" className="app-button app-primary" disabled={!sets} onClick={() => { const next = newAdSet(); addSet(next); setId(next.id); }}>New set of ads</button></header>
        {storeError && <p className="text-xs text-danger" role="alert">{storeError}</p>}
        {sets && !sets.length && <p className="app-panel p-6 text-center text-sm text-fg-muted">No ads yet. You need a picture of your product and what is true about it.</p>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(sets ?? []).map((entry) => (
            <article key={entry.id} className="app-panel flex items-center gap-3 p-3" aria-label={entry.product || 'Ads without a name'}>
              {entry.references[0] && <img src={entry.references[0].url} alt="" className="h-14 w-14 rounded object-cover" />}
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { setId(entry.id); setChosen(''); setError(''); }}><span className="block truncate text-sm font-semibold text-fg">{entry.product || 'Ads without a name'}</span><span className="block text-xs text-fg-muted">{chosenAds(entry).length} ads chosen, {entry.takes.length} made</span></button>
              <button type="button" className="app-button app-ghost text-xs" disabled={adRun?.running && adRun.setId === entry.id} aria-label={`Delete ${entry.product || 'ads without a name'}`} onClick={() => void confirmAction('The hooks, scripts and pictures of this set are deleted. Finished videos stay in the Media Bin. This cannot be undone.', { title: 'Delete this set of ads?', confirmLabel: 'Delete', danger: true }).then((yes) => (yes ? deleteSet(entry.id) : undefined)).catch((e: unknown) => setError(say(e)))}>Delete</button>
            </article>
          ))}
        </div>
      </div>
    );
  }

  const change = (next: (set: AdSet) => AdSet) => changeSet(set.id, next);
  const ads = chosenAds(set);
  const people = set.references.filter((reference) => reference.kind === 'presenter');
  const running = Boolean(adRun?.running);
  const mine = adRun?.setId === set.id ? adRun : null;
  const shown = ads.includes(chosen) ? chosen : ads[0] ?? '';
  const keys = [...new Set(ads.map(scriptKey))];
  const unwritten = keys.filter((key) => !set.scripts[key]?.action.trim());
  const promptOf = (ad: string) => promptFor(set, model, ad);
  const toMake = adsToMake(set, model.id, promptOf);
  const lengthFits = model.lengths.includes(set.seconds);
  const blocked = problems.length > 0 || !model.ready || !lengthFits || running || Boolean(busy);
  const toggle = (ad: string) => { change((now) => ({ ...now, picks: now.picks.includes(ad) ? now.picks.filter((entry) => entry !== ad) : [...now.picks, ad] })); setChosen(ad); };
  const write = (list: string[]) => void work('Writing the scripts…', async () => {
    const reply = await ask(buildScriptsPrompt(set, list));
    let missing = 0;
    change((now) => { const done = addScripts(now, list, reply); missing = done.missing; return done.set; });
    if (missing) setError(`${missing} ${missing === 1 ? 'script' : 'scripts'} did not come. Press the button again for the rest.`);
  });
  const total = (count: number) => { const price = priceText(model.price(count * set.seconds)); return price === UNKNOWN_PRICE ? price : `${price}.`; };
  const make = async (list: string[]) => {
    const yes = await confirmAction(`${list.length} ${list.length === 1 ? 'ad' : 'ads'} of ${set.seconds} s with ${model.label}.\n${total(list.length)}\n\n${list.slice(0, 12).map((ad) => adLabel(set, ad)).join('\n')}${list.length > 12 ? `\nand ${list.length - 12} more` : ''}\n\nFinished ads go to the Media Bin.`, { title: `Make ${list.length} ${list.length === 1 ? 'ad' : 'ads'}?`, confirmLabel: `Make ${list.length === 1 ? 'the ad' : `${list.length} ads`}` });
    if (yes) void startRun(set, model, list, onAddGeneratedMedia).catch((e: unknown) => setError(say(e)));
  };
  const field = (label: string, key: 'product' | 'audience' | 'offer', hint: string) => <label className="flex flex-col gap-1">{label}<input className="app-input" value={set[key]} placeholder={hint} maxLength={200} onChange={(e) => change((now) => ({ ...now, [key]: e.target.value }))} /></label>;
  const withResult = ads.filter((ad) => set.takes.some((take) => take.ad === ad) || mine?.status[ad] || mine?.failed[ad]);

  return (
    <div className="flex flex-col gap-3" data-testid="ad-studio">
      <header className="flex flex-wrap items-center gap-3">
        <button type="button" className="app-button app-secondary text-xs" onClick={() => setId('')}>&larr; All ads</button>
        <div className="min-w-0 flex-1"><h1 className="text-base font-semibold text-fg">UGC ad studio</h1><p className="text-xs text-fg-muted">One product, several ads to test.</p></div>
        <span className="text-xs text-fg" data-testid="ads-total">{ads.length} {ads.length === 1 ? 'ad' : 'ads'}{ads.length > 0 && <>. {total(toMake.length || ads.length)}</>}</span>
        <button type="button" className="app-button app-primary" disabled={blocked || !toMake.length} onClick={() => void make(toMake)}>{ads.length && !toMake.length ? 'All ads are made' : 'Review and make'}</button>
      </header>
      {(busy || (adRun?.running)) && <div className="flex items-center gap-3 rounded-md border border-line bg-card p-2 text-xs text-fg" role="status"><span className="flex-1">{busy || `Making ads: ${adRun!.done} of ${adRun!.total} finished.${adRun!.stopping ? ' No new ad is started. The ones that are being made finish, for they are paid.' : ''}`}</span>{adRun?.running && !adRun.stopping && <button type="button" className="app-button app-secondary text-xs" onClick={stopRun}>Stop</button>}</div>}
      {(error || storeError) && <p className="rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-fg" role="alert">{error || storeError}</p>}

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_14rem] xl:grid-cols-[13rem_minmax(0,1fr)_15rem]">
        <AdReferences set={set} busy={Boolean(busy) || running} change={change} run={work} />

        <div className="flex min-w-0 flex-col gap-3">
          <section className="app-panel flex flex-col gap-2 p-3 text-xs text-fg-muted" aria-label="The product">
            <h2 className="text-sm font-semibold text-fg">The product</h2>
            <div className="grid gap-2 sm:grid-cols-3">{field('Name', 'product', 'Copper bottle')}{field('Who it is for', 'audience', 'Office workers')}{field('Offer (optional)', 'offer', '₹899 until Sunday')}</div>
            <label className="flex flex-col gap-1">What is true about it<textarea className="app-input" rows={3} maxLength={6000} value={set.facts} placeholder="Made from pure copper. Holds 950 ml. Made by hand in Jaipur." onChange={(e) => change((now) => ({ ...now, facts: e.target.value }))} /></label>
            <div className="flex gap-2"><input className="app-input min-w-0 flex-1" value={address} aria-label="Address of the product page" placeholder="https:// product page (optional)" onChange={(e) => setAddress(e.target.value)} /><button type="button" className="app-button app-secondary text-xs" disabled={!address.trim() || Boolean(busy)} onClick={() => void work('Reading the page…', async () => { const read = await readSite(address, fetchPage); const lines = read.facts.filter((fact) => fact.kept).map((fact) => fact.text); change((now) => ({ ...now, facts: [now.facts.trim(), ...lines].filter(Boolean).join('\n').slice(0, 6000), product: now.product || read.siteName || '' })); })}>Read the page</button></div>
            <div className="flex flex-wrap gap-2">
              <label className="flex flex-col gap-1">Language<select className="app-select" value={set.language} onChange={(e) => change((now) => ({ ...now, language: e.target.value }))}>{MOTION_LANGUAGES.map((entry) => <option key={entry.name}>{entry.name}</option>)}</select></label>
              <label className="flex flex-col gap-1">Shape<select className="app-select" value={set.aspect} onChange={(e) => change((now) => ({ ...now, aspect: e.target.value === '16:9' ? '16:9' : '9:16' }))}><option value="9:16">Upright 9:16</option><option value="16:9">Wide 16:9</option></select></label>
              <label className="flex flex-col gap-1">Video model<select className="app-select" value={model.id} onChange={(e) => { const next = models.find((entry) => entry.id === e.target.value)!; saveReferenceVideoModel(next.id); change((now) => ({ ...now, model: next.id, seconds: next.lengths.includes(now.seconds) ? now.seconds : next.lengths.reduce((best, entry) => (Math.abs(entry - now.seconds) < Math.abs(best - now.seconds) ? entry : best), next.lengths[0]) })); }}>{models.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></label>
              <label className="flex flex-col gap-1">Length<select className="app-select" value={set.seconds} onChange={(e) => change((now) => ({ ...now, seconds: Number(e.target.value) }))}>{[...new Set([...model.lengths, set.seconds])].sort((a, b) => a - b).map((entry) => <option key={entry} value={entry}>{entry} s</option>)}</select></label>
              <PriceLine ask={model.price(set.seconds)} className="self-end pb-2" />
            </div>
            {!model.ready && <p className="text-warn">{model.reason}</p>}
            {!lengthFits && <p className="text-warn">{model.label} does not make {set.seconds} s. Choose another length.</p>}
          </section>

          <section className="app-panel flex flex-col gap-2 p-3 text-xs text-fg-muted" aria-label="Hooks and formats">
            <h2 className="text-sm font-semibold text-fg">Hooks and formats</h2>
            {set.hooks.length > 0 && (
              <div className="overflow-x-auto"><table className="w-full min-w-[30rem] border-collapse text-left"><thead><tr><th className="p-1 font-medium">Hook</th>{AD_FORMATS.map((format) => <th key={format.id} className="p-1 font-medium">{format.name}</th>)}<th className="p-1"><span className="sr-only">Remove</span></th></tr></thead>
                <tbody>{set.hooks.map((hook, row) => (
                  <tr key={hook.id} className="border-t border-line align-top">
                    <td className="w-2/5 p-1"><textarea className="app-input w-full" rows={2} maxLength={160} aria-label={`Hook ${row + 1}`} value={hook.text} onChange={(e) => change((now) => ({ ...now, hooks: now.hooks.map((entry) => (entry.id === hook.id ? { ...entry, text: e.target.value } : entry)) }))} /></td>
                    {AD_FORMATS.map((format) => <td key={format.id} className="p-1"><div className="flex flex-wrap gap-1">{people.length ? people.map((person) => { const ad = adKey(hook.id, format.id, person.id); const on = set.picks.includes(ad); return <button key={person.id} type="button" aria-pressed={on} aria-label={`${person.name}, ${format.name}, hook ${row + 1}`} onClick={() => toggle(ad)} className={`rounded-md border px-2 py-1 ${on ? 'border-accent bg-accent/15 text-fg' : 'border-line text-fg-muted'}`}>{person.name}</button>; }) : <span>Add a presenter</span>}</div></td>)}
                    <td className="p-1"><button type="button" className="app-button app-ghost text-xs" aria-label={`Remove hook ${row + 1}`} onClick={() => change((now) => removeHook(now, hook.id))}>Remove</button></td>
                  </tr>
                ))}</tbody></table></div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={`app-button text-xs ${set.hooks.length ? 'app-secondary' : 'app-primary'}`} disabled={Boolean(busy) || !route.ready || !set.product.trim() || set.hooks.length >= MAX_HOOKS} onClick={() => void work('Writing hooks…', async () => { const reply = await ask(buildHooksPrompt(set, Math.min(4, MAX_HOOKS - set.hooks.length))); change((now) => addHooks(now, reply)); })}>{set.hooks.length ? 'Suggest more hooks' : 'Suggest hooks'}</button>
              <button type="button" className="app-button app-secondary text-xs" disabled={set.hooks.length >= MAX_HOOKS} onClick={() => change((now) => ({ ...now, hooks: [...now.hooks, { id: newAdId('h'), text: '' }] }))}>Write my own</button>
              {ads.length > 0 && <button type="button" className={`app-button text-xs ${unwritten.length ? 'app-primary' : 'app-secondary'}`} disabled={Boolean(busy) || !route.ready || !unwritten.length} onClick={() => write(unwritten)}>{unwritten.length ? `Write ${unwritten.length} ${unwritten.length === 1 ? 'script' : 'scripts'}` : 'All scripts are written'}</button>}
              <PriceLine ask={route.price} />
            </div>
            {!route.ready && <p className="text-warn">{route.reason}</p>}
          </section>

          {shown && (
            <section className="app-panel flex flex-col gap-2 p-3" aria-label="Script">
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold text-fg">Script</h2><select className="app-select min-w-0 flex-1 text-xs" aria-label="Ad" value={shown} onChange={(e) => setChosen(e.target.value)}>{ads.map((ad) => <option key={ad} value={ad}>{adLabel(set, ad)}</option>)}</select>{set.scripts[scriptKey(shown)] && <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy) || !route.ready} onClick={() => write([scriptKey(shown)])}>Write again</button>}</div>
              <ScriptBox key={`${shown}-${set.references.length}-${busy}`} set={set} ad={shown} change={change} />
              <p className="text-[11px] text-fg-muted">The same words serve every presenter of this hook and format.</p>
            </section>
          )}

          {withResult.length > 0 && (
            <section className="app-panel flex flex-col gap-2 p-3" aria-label="Finished ads" data-testid="ads-results">
              <div className="flex items-center gap-2"><h2 className="flex-1 text-sm font-semibold text-fg">Finished ads</h2>{mine && !mine.running && Object.keys(mine.failed).length > 0 && <button type="button" className="app-button app-ghost text-xs" onClick={clearRun}>Clear messages</button>}</div>
              {withResult.map((ad) => {
                const { hook, format, presenter } = splitAd(ad);
                const again = !toMake.includes(ad);
                return (
                  <article key={ad} className="flex flex-col gap-2 border-t border-line pt-2 text-xs text-fg-muted" aria-label={adLabel(set, ad)}>
                    <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><strong className="block text-fg">{set.hooks.find((entry) => entry.id === hook)?.text}</strong>{formatName(format)}, {set.references.find((entry) => entry.id === presenter)?.name}</div><button type="button" className="app-button app-secondary text-xs" disabled={blocked} onClick={() => void make([ad])}>{again ? 'Make again' : `Make with ${model.label}`}</button></div>
                    {mine?.status[ad] && <p role="status">{mine.status[ad]}</p>}
                    {mine?.failed[ad] && <p className="text-danger" role="alert">Not made: {mine.failed[ad]}</p>}
                    <div className="flex flex-wrap gap-3">{set.takes.filter((take) => take.ad === ad).map((take) => (
                      <figure key={take.id} className="flex w-40 flex-col gap-1">
                        {take.url ? <video src={take.url} controls preload="metadata" className={`w-full rounded-md bg-black ${set.aspect === '9:16' ? 'aspect-[9/16]' : 'aspect-video'}`} /> : <p className="rounded-md border border-line p-2">In the Media Bin as “{take.mediaName}”</p>}
                        <figcaption>{take.modelLabel}, {take.seconds} s<br />{take.cost}{take.prompt !== promptOf(ad) && take.model === model.id ? <><br />Made from older words</> : null}</figcaption>
                        {take.url && onAddToTimeline && <button type="button" className="app-button app-secondary text-xs" onClick={() => onAddToTimeline({ id: take.id, name: take.mediaName, type: 'video', url: take.url!, source: 'generated', duration: take.seconds })}>Add to timeline</button>}
                      </figure>
                    ))}</div>
                  </article>
                );
              })}
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-3">
          <section className="app-panel flex flex-col gap-2 p-3 text-xs text-fg-muted" aria-label="Confirm every claim" data-testid="ads-claims">
            <h2 className="text-sm font-semibold text-fg">Confirm every claim</h2>
            {claims.length === 0 && <p>The claims in your hooks and scripts are listed here.</p>}
            {[...claims].sort((a, b) => Number(a.confirmed) - Number(b.confirmed)).map((claim) => (
              <article key={claim.text} className="flex flex-col gap-1 rounded-md border border-line p-2" aria-label={claim.text}>
                <strong className={claim.confirmed ? 'text-success' : 'text-warn'}>{claim.confirmed ? 'Confirmed' : 'Needs you'}</strong>
                <p className="text-fg">{claim.text}</p>
                {claim.sentences.filter((sentence) => sentence !== claim.text).map((sentence) => <p key={sentence}>“{sentence}”</p>)}
                {claim.notInFacts.length > 0 && <p className="text-warn">Not in your text: {claim.notInFacts.join(', ')}</p>}
                {!claim.confirmed && <div className="flex flex-wrap gap-1"><button type="button" className="app-button app-secondary text-xs" onClick={() => change((now) => confirmClaim(now, claim))}>It is true</button><button type="button" className="app-button app-ghost text-xs" onClick={() => change((now) => removeClaim(now, claim))}>{claim.hooks.length ? 'Remove with its hook' : 'Remove'}</button></div>}
              </article>
            ))}
            <p className="text-[11px]">Ads cannot be made until each claim is confirmed or removed. AI presenters are never shown as real customers.</p>
          </section>
          {problems.length > 0 && <section className="rounded-md border border-warn/40 bg-warn/10 p-3 text-xs text-fg" aria-label="Before the ads can be made" data-testid="ads-problems"><strong>Before the ads can be made</strong><ul className="list-disc pl-4">{problems.map((line) => <li key={line}>{line}</li>)}</ul></section>}
        </aside>
      </div>
    </div>
  );
};
export default AdStudio;
