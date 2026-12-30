/** Brand Kit, Campaign (plan 103, ADD-09): a brief, a plan the user edits and approves, then the items, each of which can be locked, replaced or remade. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { DesignCanvasState, MediaItem } from '../types';
import type { BrandKit } from '../services/brandKits';
import { PriceLine } from '../components/PriceLine';
import { DraftInput, DraftTextarea } from '../components/DraftBoxes';
import { EmptyState } from '../components/calm/CalmParts';
import { confirmAction } from '../services/appDialogs';
import { drawPlainPicture, loadPlainPictureModel, plainPictureModels, savePlainPictureModel } from '../services/plainPicture';
import { renderDesignToPng } from '../services/designRender';
import { getBase64FromUrl } from '../utils/helpers';
import { reelMediaItem } from '../reel/reelSession';
import {
  CAMPAIGN_FORMATS, MAX_CAMPAIGN_ITEMS, buildItemDesigns, campaignFormat, campaignSource, campaignTemplates, isMade, itemProblems, itemsToMake, newCampaign, newCampaignItem, normalizeCampaigns, cut,
  picturesToPay, planCampaign, wantedTotal, type Campaign, type CampaignFormat, type CampaignItem,
} from './campaign';
import { makeCampaignItem, runCampaign } from './campaignRun';
import SHORT_TEMPLATE from './campaignShort.json';

const LANGUAGES = ['English', 'Hindi', 'Gujarati', 'Marathi', 'Bengali', 'Tamil', 'Telugu', 'Urdu', 'Spanish', 'French', 'German', 'Portuguese'];
const askText = async (prompt: string) => (await import('../services/geminiService')).generateTextWithGemini3Pro(prompt);
const toBytes = async (url: string): Promise<Uint8Array> => { const { base64 } = await getBase64FromUrl(url); return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)); };
/** For a box of campaign words: the text on screen stands for the saved words when it only differs in spaces, and is tidied when it is left. */
const words = (max: number) => ({ same: (text: string, saved: string) => cut(text, max) === saved, tidy: (text: string) => cut(text, max), maxLength: max });
const safeName = (value: string): string => value.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'campaign';

const renderVideo = async (values: Record<string, string>, pictureUrl: string, name: string): Promise<MediaItem | null> => {
  const bridge = window.electron?.promo;
  if (!bridge) throw new Error('Making the video needs the desktop app.');
  const done = await bridge.render({ jobId: `campaign-${Date.now()}`, template: SHORT_TEMPLATE, values, images: { photo: await toBytes(pictureUrl) }, suggestedName: name });
  if (done.canceled) return null;
  if (!done.ok || !done.path) throw new Error(done.error || 'The video could not be made.');
  return { ...reelMediaItem(done.path, done.seconds ?? SHORT_TEMPLATE.durationSec, name), generatedBy: 'Brand campaign' };
};

/** The finished design as a picture, drawn by the code that exports it. */
const DesignThumb: React.FC<{ design: DesignCanvasState; media: MediaItem[] }> = ({ design, media }) => {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { let alive = true; setError(''); renderDesignToPng(design, media).then((next) => { if (alive) setUrl(next); }, (e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)); }); return () => { alive = false; }; }, [design, media]);
  if (error) return <p className="p-2 text-xs text-warn">{error}</p>;
  return url ? <img src={url} alt={design.name} className="max-h-64 rounded-md border border-line object-contain" /> : <span className="text-xs text-fg-muted">Drawing…</span>;
};

type Props = {
  kit: BrandKit;
  saved: unknown;
  onChange: (change: (saved: unknown) => unknown) => void;
  mediaItems: MediaItem[];
  onAddGeneratedMedia: (item: MediaItem) => void;
  onExportDesign: (dataUrl: string, name: string) => void | Promise<void>;
  onOpenDesign: (design: DesignCanvasState) => void;
};

export const CampaignPanel: React.FC<Props> = ({ kit, saved, onChange, mediaItems, onAddGeneratedMedia, onExportDesign, onOpenDesign }) => {
  const campaigns = useMemo(() => normalizeCampaigns(saved), [saved]);
  const mine = campaigns.filter((entry) => entry.kitId === kit.id);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Campaign>(() => newCampaign(kit.id));
  const campaign = mine.find((entry) => entry.id === openId) ?? draft;
  const [wanted, setWanted] = useState<Partial<Record<CampaignFormat, number>>>({ poster: 1, story: 1, thumbnail: 1, video: 1 });
  const [busy, setBusy] = useState<'plan' | 'make' | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [working, setWorking] = useState<string[]>([]);
  const [modelId, setModelId] = useState(loadPlainPictureModel);
  const stop = useRef(false);
  const alive = useRef(true);
  const media = useRef(mediaItems); media.current = mediaItems;
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop.current = true; }; }, []);
  useEffect(() => { setOpenId(null); setDraft(newCampaign(kit.id)); setNotice(''); setError(''); }, [kit.id]);

  const models = plainPictureModels();
  const model = models.find((entry) => entry.id === modelId) ?? models[0];
  const images = mediaItems.filter((item) => item.type === 'image');
  const source = campaignSource(campaign.brief, kit.name, kit.identity);
  const problems = new Map(campaign.items.map((item) => [item.id, itemProblems(item, source, kit.identity)]));
  const todo = itemsToMake(campaign.items);
  const blocked = todo.filter((item) => problems.get(item.id)?.length);
  const toPay = picturesToPay(campaign.items, (id) => mediaItems.some((entry) => entry.id === id));

  /** Every change goes through the saved list, so a run that is still going never writes over an edit. */
  const change = (id: string, edit: (entry: Campaign) => Campaign) => {
    const now = new Date().toISOString();
    if (!mine.some((entry) => entry.id === id) && id === draft.id) setOpenId(id);
    onChange((raw) => {
      const all = normalizeCampaigns(raw);
      const old = all.find((entry) => entry.id === id) ?? draft;
      const next = { ...edit(old), id, updatedAt: now };
      return all.some((entry) => entry.id === id) ? all.map((entry) => (entry.id === id ? next : entry)) : [next, ...all];
    });
  };
  const changeItem = (id: string, itemId: string, patch: Partial<CampaignItem>) => change(id, (entry) => ({ ...entry, items: entry.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)) }));
  /** New words change the finished design too, and cost nothing: the picture is used again. A finished video has to be made again. */
  const editWords = (item: CampaignItem, patch: Partial<CampaignItem>) => {
    const next = { ...item, ...patch };
    const picture = mediaItems.find((entry) => entry.id === (next.ownMediaId ?? next.mediaId));
    changeItem(campaign.id, item.id, { ...patch, ...(item.designs ? { designs: buildItemDesigns(next, brand, picture ? { mediaId: picture.id, url: picture.url } : undefined) } : {}), videoPath: undefined });
  };
  const brand = { name: kit.name, identity: kit.identity, logo: kit.logos[0] ? { url: kit.logos[0].url } : undefined };

  const plan = async () => {
    setBusy('plan'); setError(''); setNotice('');
    const id = campaign.id;
    try {
      const { items, missing } = await planCampaign({ brief: campaign.brief, language: campaign.language, brand: kit.name, identity: kit.identity, wanted }, askText, campaign.items.filter((item) => item.locked));
      change(id, (entry) => ({ ...entry, items, approved: false }));
      if (alive.current) setNotice(missing.length ? `The plan is here, but the model left out ${missing.join(', ')}. Add them by hand or plan again.` : 'The plan is here. Change what you like, then make it.');
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : String(e)); } finally { if (alive.current) setBusy(null); }
  };
  const planAgain = async () => {
    if (campaign.items.some((item) => !item.locked && isMade(item)) && !await confirmAction('Plan again? Items that are not locked are replaced. Their pictures stay in the Media Bin.', { title: 'Plan again', confirmLabel: 'Plan again' })) return;
    await plan();
  };

  const make = async (targets: CampaignItem[]) => {
    const id = campaign.id;
    stop.current = false; setBusy('make'); setError(''); setNotice('');
    change(id, (entry) => ({ ...entry, approved: true }));
    try {
      const logo = kit.logos[0] ? { url: `data:${await getBase64FromUrl(kit.logos[0].url).then(({ base64, mimeType }) => `${mimeType};base64,${base64}`)}` } : undefined;
      await runCampaign([...targets], async (item) => {
        setWorking((all) => [...all, item.id]);
        await makeCampaignItem(item, { ...brand, logo }, media.current, { drawPicture: (request) => drawPlainPicture({ model: model.id, ...request }), keep: onAddGeneratedMedia, renderVideo }, (patch) => changeItem(id, item.id, patch));
        if (alive.current) setWorking((all) => all.filter((entry) => entry !== item.id));
      }, () => stop.current);
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : String(e)); } finally { if (alive.current) { setBusy(null); setWorking([]); } }
  };
  const remake = (item: CampaignItem) => {
    const fresh = { ...item, designs: undefined, videoPath: undefined, mediaId: undefined, error: undefined };
    changeItem(campaign.id, item.id, fresh);
    void make([fresh]);
  };
  const exportItem = async (item: CampaignItem) => {
    try {
      for (const design of item.designs ?? []) await onExportDesign(await renderDesignToPng(design, mediaItems), `${safeName(design.name)}.png`);
      setNotice(`"${item.words.headline}" is in the Media Bin.`);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <div className="grid gap-4" data-testid="brand-campaign">
      {mine.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs text-fg-muted">Campaigns of this project
            <select className="app-input text-sm" value={mine.some((entry) => entry.id === openId) ? openId ?? '' : ''} disabled={busy !== null} onChange={(event) => setOpenId(event.target.value || null)}>
              <option value="">New campaign</option>
              {mine.map((entry) => <option key={entry.id} value={entry.id}>{entry.brief.slice(0, 60) || 'No brief yet'}</option>)}
            </select>
          </label>
          {openId && <button type="button" className="app-button app-secondary" disabled={busy !== null} onClick={() => { setOpenId(null); setDraft(newCampaign(kit.id)); }}>New campaign</button>}
          {openId && <button type="button" className="app-button app-secondary" disabled={busy !== null} onClick={async () => { if (!await confirmAction('Delete this campaign? Its pictures and videos stay in the Media Bin.', { title: 'Delete campaign', confirmLabel: 'Delete', danger: true })) return; onChange((raw) => normalizeCampaigns(raw).filter((entry) => entry.id !== campaign.id)); setOpenId(null); setDraft(newCampaign(kit.id)); }}>Delete</button>}
        </div>
      )}

      <section className="brand-kit__corner" aria-label="Brief">
        <h3>1. Brief</h3>
        <label className="grid gap-1 text-xs text-fg-muted">What is it about, and what should people do?
          <textarea className="app-input text-sm" rows={3} maxLength={4000} value={campaign.brief} placeholder="Our copper bottle is back for summer. It costs 799 rupees. People should order on our website." onChange={(event) => { const brief = event.target.value; if (campaign.id === draft.id && !mine.some((entry) => entry.id === draft.id)) setDraft({ ...draft, brief }); else change(campaign.id, (entry) => ({ ...entry, brief })); }} />
          <span>Write every price, date and number that may appear. The app stops an item that says a number you did not give.</span>
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs text-fg-muted">Language
            <select className="app-input text-sm" value={campaign.language} onChange={(event) => { const language = event.target.value; if (campaign.id === draft.id && !mine.some((entry) => entry.id === draft.id)) setDraft({ ...draft, language }); else change(campaign.id, (entry) => ({ ...entry, language })); }}>{LANGUAGES.map((entry) => <option key={entry}>{entry}</option>)}</select>
          </label>
          {CAMPAIGN_FORMATS.map((format) => (
            <label key={format.id} className="grid gap-1 text-xs text-fg-muted" title={format.hint}>{format.label}
              <input type="number" min={0} max={6} className="app-input w-20 text-sm" value={wanted[format.id] ?? 0} onChange={(event) => setWanted((all) => ({ ...all, [format.id]: Math.max(0, Math.min(6, Math.floor(Number(event.target.value) || 0))) }))} />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={`app-button ${campaign.items.length ? 'app-secondary' : 'app-primary'}`} disabled={busy !== null || !campaign.brief.trim() || !wantedTotal(wanted)} onClick={() => { void planAgain(); }}>{busy === 'plan' ? 'Planning…' : campaign.items.length ? 'Plan again' : 'Make a plan'}</button>
          <span className="text-xs text-fg-muted">Uses your text model once. No picture is made yet.</span>
          {campaign.items.length === 0 && <button type="button" className="app-button app-secondary" disabled={busy !== null} onClick={() => change(campaign.id, (entry) => ({ ...entry, items: [newCampaignItem('poster')] }))}>Write the plan myself</button>}
        </div>
      </section>
      {error && <p className="text-sm text-warn" role="alert">{error}</p>}
      {notice && <p className="text-sm" role="status">{notice}</p>}

      {campaign.items.length === 0 ? <EmptyState title="No plan yet" text="Write the brief and press Make a plan. You can change every item before anything is paid." /> : (
        <>
          <section className="brand-kit__corner" aria-label="Make">
            <h3>2. Check the plan, then make it</h3>
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1 text-xs text-fg-muted">Picture model
                <select className="app-input text-sm" value={model.id} disabled={busy !== null} onChange={(event) => { setModelId(event.target.value); savePlainPictureModel(event.target.value); }}>{models.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select>
              </label>
              <button type="button" className="app-button app-primary" disabled={busy !== null || !todo.length || blocked.length > 0} onClick={() => { void make(todo); }}>{busy === 'make' ? 'Making…' : !todo.length ? 'Everything is made' : `Approve and make ${todo.length} ${todo.length === 1 ? 'item' : 'items'}`}</button>
              {busy === 'make' && <button type="button" className="app-button app-secondary" onClick={() => { stop.current = true; setNotice('Stops after the items that are being made now.'); }}>Stop</button>}
              {toPay > 0 ? <PriceLine ask={'free' in model.price ? model.price : { ...model.price, units: toPay } as typeof model.price} /> : <span className="text-xs text-fg-muted">No new pictures: no cost</span>}
              <label className="grid gap-1 text-xs text-fg-muted">Add an item
                <select className="app-input text-sm" value="" disabled={busy !== null || campaign.items.length >= MAX_CAMPAIGN_ITEMS} onChange={(event) => { const format = event.target.value as CampaignFormat; if (format) change(campaign.id, (entry) => ({ ...entry, items: [...entry.items, newCampaignItem(format)] })); }}><option value="">Choose…</option>{CAMPAIGN_FORMATS.map((format) => <option key={format.id} value={format.id}>{format.label}</option>)}</select>
              </label>
            </div>
            {blocked.length > 0 && <p className="text-xs text-warn" role="status">{blocked.length} {blocked.length === 1 ? 'item needs' : 'items need'} a change first. The reason stands on each one.</p>}
          </section>

          <div className="grid gap-3 xl:grid-cols-2">
            {campaign.items.map((item, index) => {
              const format = campaignFormat(item.format);
              const off = item.locked === true || busy !== null;
              const video = mediaItems.find((entry) => entry.type === 'video' && entry.url === item.videoPath);
              const issues = isMade(item) ? [] : problems.get(item.id) ?? [];
              const field = (key: 'headline' | 'line' | 'button', label: string, max: number) => (
                <label className="grid gap-1 text-xs text-fg-muted">{label}<DraftInput className="app-input text-sm" {...words(max)} disabled={off} value={item.words[key]} onChange={(text) => editWords(item, { words: { ...item.words, [key]: text } })} /></label>
              );
              return (
                <article key={item.id} className="brand-kit__corner content-start" aria-label={`${format.label} ${index + 1}`} data-testid="campaign-item">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="mr-auto">{format.label} <span className="text-xs font-normal text-fg-muted">{format.shape}{working.includes(item.id) ? ' · making…' : isMade(item) ? ' · made' : ''}</span></strong>
                    <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={item.locked === true} disabled={busy !== null} onChange={(event) => changeItem(campaign.id, item.id, { locked: event.target.checked })} />Locked</label>
                    <button type="button" className="app-button app-secondary text-xs" disabled={off} onClick={() => change(campaign.id, (entry) => ({ ...entry, items: entry.items.filter((other) => other.id !== item.id) }))}>Remove</button>
                  </div>
                  {item.designs && <div className="flex gap-2 overflow-x-auto pb-1">{item.designs.map((design, page) => <button key={design.id} type="button" className="shrink-0" title="Open in Design" aria-label={`Open ${item.words.headline}${item.designs!.length > 1 ? ` page ${page + 1}` : ''} in Design`} onClick={() => onOpenDesign({ ...design, selectedElementId: null })}><DesignThumb design={design} media={mediaItems} /></button>)}</div>}
                  {video && <video src={video.url} controls preload="metadata" className="max-h-64 justify-self-start rounded-md" />}
                  {field('headline', item.format === 'carousel' ? 'Name of the post' : 'Headline', 60)}
                  {item.format !== 'carousel' && field('line', 'Line', 120)}
                  {item.format !== 'carousel' && field('button', 'Button', 24)}
                  {(item.format === 'carousel' || item.format === 'video') && (
                    <fieldset className="grid gap-2"><legend className="text-xs text-fg-muted">{item.format === 'video' ? 'Three points' : 'Pages'}</legend>
                      {(item.format === 'video' ? [0, 1, 2].map((n) => item.pages[n] ?? { headline: '', line: '' }) : item.pages).map((page, n, pages) => {
                        const set = (patch: Partial<typeof page>) => editWords(item, { pages: pages.map((other, k) => (k === n ? { ...other, ...patch } : other)) });
                        return (
                          <div key={n} className="flex flex-wrap gap-2">
                            <DraftInput className="app-input min-w-0 flex-1 text-sm" aria-label={`${item.format === 'video' ? 'Point' : 'Page'} ${n + 1}`} {...words(60)} disabled={off} value={page.headline} onChange={(headline) => set({ headline })} />
                            {item.format === 'carousel' && <DraftInput className="app-input min-w-0 flex-1 text-sm" aria-label={`Text of page ${n + 1}`} {...words(120)} disabled={off} value={page.line} onChange={(line) => set({ line })} />}
                          </div>
                        );
                      })}
                      {item.format === 'carousel' && item.pages.length < 6 && <button type="button" className="app-button app-secondary justify-self-start text-xs" disabled={off} onClick={() => editWords(item, { pages: [...item.pages, { headline: '', line: '' }] })}>Add a page</button>}
                    </fieldset>
                  )}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="grid gap-1 text-xs text-fg-muted">Picture
                      <select className="app-input text-sm" disabled={off} value={item.ownMediaId ?? ''} onChange={(event) => editWords(item, { ownMediaId: event.target.value || undefined })}><option value="">Made by the model</option>{images.map((image) => <option key={image.id} value={image.id}>{image.name}</option>)}</select>
                    </label>
                    {item.format !== 'video' && item.format !== 'carousel' && <label className="grid gap-1 text-xs text-fg-muted">Layout<select className="app-input text-sm" disabled={off} value={item.templateId} onChange={(event) => editWords(item, { templateId: event.target.value })}>{campaignTemplates(item.format).map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>}
                  </div>
                  {!item.ownMediaId && <label className="grid gap-1 text-xs text-fg-muted">What the picture shows<DraftTextarea className="app-input text-sm" rows={2} {...words(700)} disabled={off} value={item.picture} onChange={(picture) => changeItem(campaign.id, item.id, { picture })} /></label>}
                  {issues.map((issue) => <p key={issue} className="text-xs text-warn">{issue}</p>)}
                  {item.error && <p className="text-xs text-warn" role="alert">{item.error}</p>}
                  {isMade(item) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {item.designs && <button type="button" className="app-button app-secondary text-xs" onClick={() => { void exportItem(item); }}>Save to Media Bin</button>}
                      <button type="button" className="app-button app-secondary text-xs" disabled={off || Boolean(problems.get(item.id)?.length)} onClick={() => remake(item)}>{item.ownMediaId ? 'Make again' : 'New picture'}</button>
                      {!item.ownMediaId && <PriceLine ask={model.price} />}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
