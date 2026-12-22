/** Brand Kit: colours, fonts, tone and words of a brand (plan 103, ADD-09), typed in or read from the brand's own website. */
import React, { useEffect, useState } from 'react';
import { BRAND_COLOUR_ROLES, BRAND_FONTS, brandFontStack, cleanWordList, contrastRatio, resolveBrandColours, type BrandColourRole, type BrandIdentity } from '../services/brandIdentity';
import { CAPTION_STYLES } from '../captionStyles/captionStyles';
import { readSite } from '../reel/adSession';
import type { SiteRead } from '../reel/siteFacts';

const readPage = async (url: string): Promise<string> => {
  const bridge = window.electron?.reel?.readPage;
  if (!bridge) throw new Error('Reading a website works in the desktop app');
  const result = await bridge({ url });
  if (!result.ok || typeof result.text !== 'string') throw new Error(result.error || 'The page could not be read.');
  return result.text;
};

/** A text box that saves when it is left, so each letter does not write the kit to disk. */
const SavedText: React.FC<{ label: string; hint?: string; value: string; max: number; placeholder?: string; rows?: number; onSave: (value: string) => void }> = ({ label, hint, value, max, placeholder, rows = 2, onSave }) => {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  return (
    <label className="grid gap-1 text-xs text-fg-muted">
      <span>{label}</span>
      <textarea className="app-input text-sm" rows={rows} maxLength={max} value={draft} placeholder={placeholder} onChange={(event) => setDraft(event.target.value)} onBlur={() => { if (draft.trim() !== value) onSave(draft); }} />
      {hint && <span>{hint}</span>}
    </label>
  );
};

export const BrandIdentityPanel: React.FC<{ name: string; identity?: BrandIdentity; onChange: (patch: Partial<BrandIdentity>) => void }> = ({ name, identity, onChange }) => {
  const [address, setAddress] = useState(identity?.website ?? '');
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [site, setSite] = useState<SiteRead | null>(null);
  const [role, setRole] = useState<BrandColourRole>('main');
  const colours = resolveBrandColours(identity?.colours);
  const setColour = (id: BrandColourRole, value?: string) => onChange({ colours: { ...identity?.colours, [id]: value } });
  const wantedText = identity?.colours?.text;
  const read = async () => {
    setError(''); setReading(true); setSite(null);
    try { const found = await readSite(address, readPage); setSite(found); onChange({ website: found.url }); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setReading(false); }
  };
  const description = site?.facts.find((fact) => fact.kind === 'description')?.text;

  return (
    <div className="grid gap-4" data-testid="brand-identity">
      <section className="brand-kit__corner" aria-label="Read a website">
        <h3>Start from your website</h3>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-xs text-fg-muted">Address of your website<input className="app-input text-sm" value={address} placeholder="mybrand.com" onChange={(event) => setAddress(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && address.trim()) void read(); }} /></label>
          <button type="button" className="app-button app-secondary" disabled={reading || !address.trim()} onClick={() => { void read(); }}>{reading ? 'Reading…' : 'Read website'}</button>
        </div>
        <p className="brand-kit__hint">Free. The app reads one page and shows what it finds. Nothing goes into the kit until you choose it. Use only a site you own or may use.</p>
        {error && <p className="text-xs text-warn" role="alert">{error}</p>}
        {site && (
          <div className="grid gap-2" data-testid="brand-site">
            {site.assets.colours.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                <label className="flex items-center gap-2">Colours found. Press one to use it as
                  <select className="app-input text-xs" value={role} onChange={(event) => setRole(event.target.value as BrandColourRole)}>{BRAND_COLOUR_ROLES.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select>
                </label>
                {site.assets.colours.map((colour) => <button key={colour} type="button" className="h-7 w-7 rounded-full border border-line" style={{ background: colour }} aria-label={`Use ${colour}`} title={colour} onClick={() => setColour(role, colour)} />)}
              </div>
            ) : <p className="brand-kit__hint">No clear brand colour was found on that page.</p>}
            {description && description !== identity?.about && (
              <div className="flex flex-wrap items-center gap-2 text-xs"><span className="min-w-0 flex-1">"{description}"</span><button type="button" className="app-button app-secondary text-xs" onClick={() => onChange({ about: description })}>Use as "What the brand does"</button></div>
            )}
          </div>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="brand-kit__corner content-start" aria-label="Colours">
          <h3>Colours</h3>
          {BRAND_COLOUR_ROLES.map((entry) => {
            const value = identity?.colours?.[entry.id];
            return (
              <div key={entry.id} className="flex items-center gap-2 text-sm">
                <input type="color" className="h-8 w-12 cursor-pointer rounded border border-line bg-transparent" value={value ?? colours[entry.id]} aria-label={`${entry.label} colour`} onChange={(event) => setColour(entry.id, event.target.value)} />
                <span className="min-w-0 flex-1"><strong>{entry.label}</strong> <span className="text-xs text-fg-muted">{entry.hint}</span></span>
                <span className="font-mono text-xs text-fg-muted">{value ?? 'not set'}</span>
                {value && <button type="button" className="app-button app-secondary text-xs" onClick={() => setColour(entry.id, undefined)} aria-label={`Clear the ${entry.label.toLowerCase()} colour`}>Clear</button>}
              </div>
            );
          })}
          {wantedText && contrastRatio(colours.background, wantedText) < 4.5 && <p className="text-xs text-warn" role="status">This text colour is hard to read on the background. Designs use {colours.text} instead.</p>}
        </section>

        <section className="brand-kit__corner content-start" aria-label="Fonts and captions">
          <h3>Fonts and captions</h3>
          {([['headingFont', 'Headlines'], ['bodyFont', 'Other text']] as const).map(([key, label]) => (
            <label key={key} className="grid gap-1 text-xs text-fg-muted">{label}
              <select className="app-input text-sm" value={identity?.[key] ?? ''} onChange={(event) => onChange({ [key]: event.target.value })}><option value="">Not set (clean)</option>{BRAND_FONTS.map((font) => <option key={font.id} value={font.id}>{font.label}</option>)}</select>
            </label>
          ))}
          <label className="grid gap-1 text-xs text-fg-muted">Caption look
            <select className="app-input text-sm" value={identity?.captionStyleId ?? ''} onChange={(event) => onChange({ captionStyleId: event.target.value })}><option value="">Not set</option>{CAPTION_STYLES.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}</select>
          </label>
          <div className="rounded-lg border border-line p-4" style={{ background: colours.background, color: colours.text }} aria-label="How it looks together" data-testid="brand-sample">
            <div className="text-xl font-bold" style={{ fontFamily: brandFontStack(identity?.headingFont) }}>{name}</div>
            <div className="text-sm" style={{ fontFamily: brandFontStack(identity?.bodyFont) }}>A line of text, हिंदी में भी</div>
            <div className="mt-2 flex gap-1">{(['main', 'second', 'accent'] as const).map((id) => <span key={id} className="h-3 w-10 rounded-full" style={{ background: colours[id] }} />)}</div>
          </div>
        </section>
      </div>

      <section className="brand-kit__corner" aria-label="Voice and words">
        <h3>Voice and words</h3>
        <p className="brand-kit__hint">These go along when the app writes texts for this brand.</p>
        <div className="grid gap-3 lg:grid-cols-2">
          <SavedText label="What the brand does" value={identity?.about ?? ''} max={600} rows={3} placeholder="Copper bottles made by hand in Jaipur" onSave={(about) => onChange({ about })} />
          <SavedText label="Who it is for" value={identity?.audience ?? ''} max={300} rows={3} placeholder="Families who want less plastic at home" onSave={(audience) => onChange({ audience })} />
          <SavedText label="How it speaks" value={identity?.tone ?? ''} max={400} rows={3} placeholder="Warm and plain. Short sentences. Never shouts." onSave={(tone) => onChange({ tone })} />
          <SavedText label="Words it never uses" value={(identity?.bannedWords ?? []).join(', ')} max={2000} rows={3} placeholder="cheap, best ever, miracle" hint="Separate them with commas. A campaign item that uses one cannot be made." onSave={(value) => onChange({ bannedWords: cleanWordList(value) })} />
        </div>
      </section>
    </div>
  );
};
