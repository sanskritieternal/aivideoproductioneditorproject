import React, { useEffect, useMemo, useRef, useState } from 'react';
import { exampleValues } from './promoLoader';
import { drawPromoFrame } from './promoRender';
import { usePromoFonts } from './promoFonts';
import { PROMO_SIZES, type PromoTemplate } from './promoTypes';
import { cardFacts, filterTemplates, galleryChips, loopTime, posterTime, PROMO_CATEGORY_LABELS, type PromoFilter, type PromoPrefs } from './promoGallery';

const CARD_WIDTH = 150;

/** A card's picture: a still at first, and the template running in a loop while the pointer or the keyboard is on the card. Only that card draws. */
const CardPreview: React.FC<{ template: PromoTemplate; playing: boolean }> = ({ template, playing }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = PROMO_SIZES[template.aspect];
  const height = Math.round((CARD_WIDTH * size.height) / size.width);
  const values = useMemo(() => exampleValues(template), [template]);
  const fontsReady = usePromoFonts();
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return undefined;
    const draw = (t: number) => drawPromoFrame(ctx, { template, values, t, width: CARD_WIDTH, height });
    if (!playing) { draw(posterTime(template)); return undefined; }
    let raf = 0;
    const started = performance.now();
    const tick = (now: number) => { draw(loopTime(template, (now - started) / 1000)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [template, values, playing, height, fontsReady]);
  return <canvas ref={ref} width={CARD_WIDTH} height={height} className="h-auto w-full rounded-md" aria-hidden="true" />;
};

type CardProps = { template: PromoTemplate; favourite: boolean; onUse: (id: string) => void; onToggleFavourite: (id: string) => void };

const TemplateCard: React.FC<CardProps> = ({ template, favourite, onUse, onToggleFavourite }) => {
  const [playing, setPlaying] = useState(false);
  return (
    <article
      className="flex w-[11.5rem] flex-col gap-2 rounded-md border border-fg/10 bg-card p-2"
      onMouseEnter={() => setPlaying(true)} onMouseLeave={() => setPlaying(false)} onFocus={() => setPlaying(true)} onBlur={() => setPlaying(false)}
      data-testid={`promo-card-${template.id}`}
    >
      <div className="relative">
        <CardPreview template={template} playing={playing} />
        <button
          type="button" className="absolute right-1 top-1 grid min-h-[24px] min-w-[24px] place-items-center rounded-full bg-black/55 px-2 py-0.5 text-sm leading-none text-white"
          onClick={() => onToggleFavourite(template.id)} aria-pressed={favourite} aria-label={favourite ? `Remove ${template.name} from favourites` : `Add ${template.name} to favourites`}
          data-testid={`promo-fav-${template.id}`}
        >{favourite ? '★' : '☆'}</button>
      </div>
      <div>
        <div className="text-sm font-semibold text-fg">{template.name}</div>
        <div className="text-[11px] text-fg-muted">{cardFacts(template)} · {PROMO_CATEGORY_LABELS[template.category]}</div>
        {template.summary && <div className="mt-1 text-[11px] text-fg-muted">{template.summary}</div>}
      </div>
      <button type="button" className="app-button app-secondary mt-auto text-xs" onClick={() => onUse(template.id)} data-testid={`promo-use-${template.id}`}>Use template</button>
    </article>
  );
};

const EMPTY_TEXT: Partial<Record<PromoFilter, string>> = {
  favourites: 'No favourites yet. Press the star on a template to keep it here.',
  recent: 'Nothing used lately. The templates you use will show here.',
};

type GalleryProps = { templates: readonly PromoTemplate[]; prefs: PromoPrefs; onUse: (id: string) => void; onToggleFavourite: (id: string) => void; problems?: number };

export const PromoGallery: React.FC<GalleryProps> = ({ templates, prefs, onUse, onToggleFavourite, problems = 0 }) => {
  const [filter, setFilter] = useState<PromoFilter>('all');
  const chips = useMemo(() => galleryChips(templates, prefs), [templates, prefs]);
  // A chip that has gone (the last favourite was removed) must not leave an empty page behind.
  const active: PromoFilter = chips.some((chip) => chip.filter === filter) ? filter : 'all';
  const shown = useMemo(() => filterTemplates(templates, active, prefs), [templates, active, prefs]);
  return (
    <div className="flex flex-col gap-3" data-testid="promo-gallery">
      <header>
        <h1 className="text-base font-semibold text-fg">Promo Templates</h1>
        <p className="text-xs text-fg-muted">Pick a template, add your content and brand, watch it, then make the video.</p>
      </header>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Template categories">
        {chips.map((chip) => (
          <button key={chip.filter} type="button" role="tab" aria-selected={active === chip.filter} onClick={() => setFilter(chip.filter)}
            className={`app-button text-xs ${active === chip.filter ? 'app-primary' : 'app-secondary'}`} data-testid={`promo-chip-${chip.filter}`}>
            {chip.label} <span className="opacity-70">{chip.count}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-fg-muted" data-testid="promo-gallery-empty">{EMPTY_TEXT[active] ?? 'No templates here yet.'}</p>
      ) : (
        <>
          {(['16:9', '9:16'] as const).filter((aspect) => shown.some((template) => template.aspect === aspect)).map((aspect) => (
            <section key={aspect} className="flex flex-col gap-2" aria-label={aspect === '16:9' ? 'Wide templates' : 'Tall templates'}>
              <h2 className="text-sm font-semibold text-fg">{aspect === '16:9' ? 'Wide (16:9)' : 'Tall (9:16)'}</h2>
              <div className="flex flex-wrap items-stretch gap-3">
                {shown.filter((template) => template.aspect === aspect).map((template) => <TemplateCard key={template.id} template={template} favourite={prefs.favourites.includes(template.id)} onUse={onUse} onToggleFavourite={onToggleFavourite} />)}
              </div>
            </section>
          ))}
        </>
      )}
      {problems > 0 && <p className="text-[11px] text-fg-muted">{problems} template file(s) were left out because they have mistakes; the console names them.</p>}
    </div>
  );
};

export default PromoGallery;
