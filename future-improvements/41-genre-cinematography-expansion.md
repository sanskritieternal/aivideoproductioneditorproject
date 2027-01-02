# Genre chips and genre camera starters, from the Genre-Specific Cinematography Expansion V2

Priority: Useful
Size: Small (chips), medium (genre to camera starters), small (niche notes).
Status: Built and completed (APP-188, APP-191, APP-192, GEN-041): 15 new genre chips and 29 cinematic presets with 27 genre starters in 3.2.135 and 3.2.136, the Commercial subject field in 3.2.138, the lens additions, and the generator niche notes (Meditation and others, GEN-041, generator commit 7404b81). Checked live in the packaged build. Written 2026-11-30 from `C:\Users\Eternal\Downloads\AI_GENRE_SPECIFIC_CINEMATOGRAPHY_EXPANSION_V2.zip` (40 files, 1.7 MB).
Related: [40 Camera library: where to add](40-camera-library-where-to-add.md), [30 Genre and Era chips](30-genre-era-chips-from-reference-lists.md) (built), [32 Film look layer](32-film-look-layer.md).

## What the library really is
- 240 recipes: 30 genres with exactly 8 recipes each, no sub-genres. The package says openly that all recipes are editorial inventions by its author and asserts no model support; its model-adapter file is empty.
- One template filled in 240 times. About 56% of a recipe's text is identical in all 30 genres and about 1% is unique to one recipe. Only about 8 short fields vary (title, shot size, angle, movement, lens, focus plan, purpose, end frame). There is no lighting, colour, sound, film look or pacing content in any recipe.
- Only 228 distinct camera setups and about 105 to 127 distinct movement phrases; the 240 prompts reduce to 32 skeletons. Faults to avoid copying: "a 85mm" (52 times), "focus focus", every prompt says "8-second", several "medium wide" recipes are linked to the extreme-wide id, snap zooms contradict the "no unexpected zoom" line in the same prompt.
- The 30 genre files, the JSON and the registry agree exactly; the master file is a header plus the 30 files verbatim.
- Worth taking: the one guard-rail line per genre (camera grammar, principle, avoid) and the 8 situations per genre, mapped to our ids. Not worth taking: the prompts, the V1 crosswalk, the schema, the adapter template, the master.

## Fit with the app (checked against source and the 28 niche files)
- **Many of the 30 are formats, not story genres.** Product, fashion, food, sports, automotive, real estate, interviews and medical explainers belong in the production formats (`src/data/productionFormats.ts` has commercial and podcast but no fashion, food, sports or car format) or as a subject option under Commercial, not in the World genre chips.
- **Camera ids:** about 41 of the first 64 recipes map cleanly to our shot types, movements and lenses; about 40 of 56 in the last seven files do; some movements have no match ("optical-independent dolly pull", "locked rig perspective", "predictive pan").
- **Lenses we lack:** 20, 28, 40, 65, 70 and 100 mm macro, and 150 to 400 mm for wildlife (our longest is 135 mm). 37 of 56 recipes in one group use lenses we have.
- **Niches:** historical, sci-fi, wildlife and travel match existing niches; anime matches Cartoon; spiritual matches Sanatan; children matches Cartoon and partly Pets; nature matches Nature_Earth_Environment; mystery matches Security_Crime; food, sports and automotive match Food_Agriculture, Sports_Games and Transport_Vehicles. No niche for meditation, urban, real estate, experimental, product, fashion.
- **Our Ayurveda, Health and Sanatan niche rules are stricter than the library's files** (disclaimers, source rules, ask first, no invented verses, no step-by-step ritual, no high or aerial shots of sacred places). Where they disagree the niche wins.

## Proposals
1. **New genre chips (about 15, after removing duplicates among the readers' proposals).** Wildlife documentary, Bird and insect behaviour, Landscape film, Scenic drone film, Underwater documentary, Medical explainer, Wellness and yoga, Ayurveda and traditional medicine, Meditation and relaxation, Podcast and talk show, Urban street film, Architecture film, Property showcase, Botanical macro, Devotional film. Check each against the 100-plus existing chips before adding (Nature documentary and Documentary explainer exist).
2. **Production-format additions or a subject option under Commercial** for product, fashion, food, sports and automotive.
3. **A genre to camera starter table** (shot type, movement, lens, from our ids, about 24 clean recipes to start, three per genre). Shown as a suggestion the user accepts; it only fills empty fields, never overwrites, and respects the niche rules. It also seeds the Creative DNA camera behaviour and lighting intent. Lighting we write ourselves.
4. **Lens list:** add 20, 28, 40, 65, 70 and 100 mm macro; decide about long lenses (150 to 400 mm).
5. **Niche notes in the script generator:** a short Meditation note, a reminder to avoid on-screen text or numbers in Health, Science and Education, and camera notes for Sanatan, Cartoon, Nature and Security_Crime.

**Cartoon update (GEN-093).** The film brief supplies the audience, tone and any limits on fear or peril. The preset asks for steady face close-ups and consistent character designs. Camera starters are suggestions. The Kids’ stories preset sets the audience and tone, and Made for kids supplies the YouTube audience setting.

## Do not add
The prompts and boilerplate; 70 mm and 100 mm rig and car-mounted recipes; recipes that end on readable text or data; fake evidence (10-R003, 10-R007); the "safe" yoga pose claim (14-R004) and remedy-preparation or patient-consultation shots (14-R003, 13-R005); scripture reading, offering gestures and aerial views of sacred places; transformation shots (05R003); snap zooms.

## Defaults and custom
Genre chips stay empty by default, multi-select, with "My genres" for the user's own. Starters are suggestions, never automatic. See plan 40 for "My movements".

## Done when
Chips and format entries added with tests; starter table shown on request and checked on three genres with a short video-model test; niche notes in the generator's folder with the checker passing on the four projects.

## Open questions
- Production-format entries or a subject option under Commercial?
- Do you want 100 mm macro and long lenses added to the lens list now or with the cinematic preset picker (plan 40, item 8)?
