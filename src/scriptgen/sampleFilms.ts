// Two more finished sample films for the field tests, of kinds the 3D cartoon is not: a 40 second product commercial and a 56 second documentary with
// sources, a custom director persona and a film look (GEN-059). They fill the fields the cartoon leaves empty on purpose (commercial subject, product
// branding notes, custom persona prompt, linked sources). Tests read them through `sampleFilms()`.
import { approveBible, defaultBible, withBible } from './bible.ts';
import { approveBrief, createRun } from './brief.ts';
import { contextFromLibrary } from './checker/index.ts';
import { approveResearch, withResearch } from './research.ts';
import { approveScript, startScript, withScript } from './script.ts';
import { shotsOf, withShots } from './shots.ts';
import { lib, niche } from './testRun.ts';
import type { Run } from './types.ts';

type Film = { name: string; run: Run; context: ReturnType<typeof contextFromLibrary> };
type ShotSpec = { key: string; act: string; chars: string[]; message: string; speaker?: string };

// Valid preset ids, used in turn so that every shot looks different on the page.
const SHOT_TYPES = ['wide', 'medium', 'closeup', 'two_shot', 'low_angle', 'establishing', 'medium_closeup'];
const LIGHTS = ['natural', 'golden', 'soft_mist', 'studio', 'sunrise', 'volumetric'];
const LENSES = ['24mm', '35mm', '50mm', '85mm', '28mm'];
const MOVES = ['dolly-in', 'pan-right', 'crane-up', 'truck-left', 'zoom-in', 'orbit'];
const TRANSITIONS = ['CROSS_FADE', 'SWIPE_LEFT', 'DIP_TO_WHITE', 'FADE_TO_WHITE', 'ZOOM_IN'];
const COMPOSITIONS = ['rule_of_thirds', 'centered', 'leading_lines', 'golden_ratio', 'layered_depth'];
const SIDES = ['center', 'center', 'center', 'center'];

const draftsOf = (specs: ShotSpec[], locks: Record<string, string>, sources: string) => {
  const drafts: Record<string, Record<string, unknown>> = {};
  specs.forEach((spec, i) => {
    const lockText = spec.chars.filter((c) => locks[c]).map((c) => locks[c]).join('; ');
    drafts[spec.key] = {
      action: spec.act, prompt: `${spec.act}. ${lockText}`.trim(), keyMessage: spec.message, cameraAngle: 'eye level, steady', shotType: SHOT_TYPES[i % SHOT_TYPES.length], lighting: LIGHTS[i % LIGHTS.length],
      camera: 'auto', lens: LENSES[i % LENSES.length], yaw: 0, pitch: 0, motionPrompt: 'slow, smooth movement toward the subject', movement: MOVES[i % MOVES.length], music: i === 0 ? 'calm, steady, modern' : '',
      sfx: 'soft room tone', transition: TRANSITIONS[i % TRANSITIONS.length], sources, focus: 'deep', stability: 'gimbal', pace: 'steady', composition: COMPOSITIONS[i % COMPOSITIONS.length], weather: 'clear',
      eyeline: 'at_subject', screenSide: SIDES[i % SIDES.length], focalLength: '35', aperture: '4', focusDistance: '3', audioPolicy: 'narration-only', videoResolution: '1080p', clipSeconds: '8',
      cast: spec.chars.join(', '), voice: spec.speaker ?? '', leaveOut: 'text, logos', persona: '', continuity: '', dna: '', triggers: '', voiceSource: 'auto', transitionSeconds: '1',
    };
  });
  return drafts;
};

const commercial = (): Film => {
  const sampleNiche = { ...niche, id: 'Product', name: 'Product' };
  const library = { ...lib, niches: [sampleNiche] };
  let run: Run = createRun('Kite & Co: a glass water bottle for the long walk', 'Product', 'step-by-step', library);
  Object.assign(run.brief, {
    promise: 'The viewer wants the bottle for their next walk.', audience: 'Adults 25 to 45 who walk or hike on weekends.', lengthSeconds: '40', secondsPerShot: '8', productionFormat: 'commercial', aspectRatio: '16:9',
    narrationLanguage: 'English', onScreenText: 'key terms', narratorSetup: 'one narrator', narratorVoice: 'man', visualStyle: 'clean product film: soft daylight, honest colours, shallow depth', tone: 'calm, confident',
    mustInclude: 'the bottle in every shot', mustAvoid: 'health claims', cardNarration: 'off', preferredSources: 'the maker\'s own product sheet', titleCardSeconds: '8', bannerSeconds: '8', endCardSeconds: '8', filmLook: 'Natural',
  });
  run = approveBrief(run, library);
  run = withResearch(run, { question: 'What is the bottle?', sources: [{ id: 'S1', url: 'https://example.com/kite-co/bottle', title: 'Kite and Co bottle product sheet', type: 'reference', why: 'The facts of the bottle', tags: 'product', checked: true }],
    facts: [{ id: 'F1', fact: 'The bottle holds 500 ml and is made of borosilicate glass.', sources: ['S1'], confidence: 'high', notes: '' }], disputed: [], doNotClaim: ['any health claim'], terms: [], show: [], openItems: [] });
  run = approveResearch(run);
  const bible = defaultBible(run);
  Object.assign(bible.basics, { title: 'Kite and Co Glass Bottle', logline: 'A walker fills a glass bottle at dawn and takes it on the long way home.', directorPersona: 'None', projectType: 'commercial', commercialSubject: 'product', videoResolution: '1080p', projectLanguage: 'en', audienceAnalysis: 'Weekend walkers who like simple, lasting things.', projectGroup: 'Product', projectSubgroup: 'Bottles' });
  Object.assign(bible.dna, { directorMode: 'product_hero', emotionalVector: 'restrained', pacingMode: 'measured', characterEnergy: 'stoic', cameraBehavior: 'gliding', editRhythm: 'invisible', lightingIntent: 'studio', notes: 'The bottle is the hero.' });
  Object.assign(bible.universe, { universeName: 'The long walk', genre: 'lifestyle', tone: 'calm', era: 'today', rules: 'Nothing is claimed that the product sheet does not say.' });
  Object.assign(bible.look, { styleReferences: 'clean product photography', styleWeight: '0.5', midjourneyParams: '--ar 16:9' });
  bible.places = [{ id: 'ENV-TRAIL', name: 'Hill trail', description: 'A dry hill trail at dawn.', prompt: 'dry hill trail at dawn, soft light', timeOfDay: 'sunrise' }];
  bible.characters.push({ id: 'CH-WALKER', fields: { id: 'CH-WALKER', name: 'Walker', description: 'A woman of about 35 in a green jacket.', prompt: 'woman about 35, green jacket, short dark hair', backstory: 'A weekend hiker.', characterGoals: 'Finish the long walk.', characterArc: 'Calm to content.', personalityNotes: 'quiet', voiceNotes: 'Woman, calm', speechStyle: 'few words', gestureNotes: 'unhurried', doDontRules: 'Do not show her face to camera.', designNotes: 'plain clothes', consistencyNotes: 'green jacket always', relationships: '', consistencyLocks: 'woman about 35; green jacket; short dark hair', lockStates: '', recognitionSignature: 'green jacket', baseReferenceMode: 'auto', baseAge: '35', outfits: '', ageVariants: '', characterPerspective: 'auto', characterBackground: 'auto', scaleReferenceNote: '', useNotesInPrompts: '', tags: 'walker' } });
  bible.props = [{ id: 'PROP-BOTTLE', type: 'product', name: 'Kite and Co bottle', description: 'A 500 ml clear glass bottle with a steel cap.', prompt: 'clear plain glass bottle with a steel cap', propStatePrompt: 'full of water, beads of cold water on the glass', brandingColorNotes: 'steel grey cap, clear glass', brandingApplicationPrompt: 'a small engraved kite on the glass, no other text', leaveOut: 'any other brand' }];
  run = approveBible(withBible(run, bible));
  const script = startScript(run);
  script.chapters.forEach((c, i) => { c.title = ['Dawn', 'The walk', 'The bottle', 'Home'][i] ?? `Part ${i + 1}`; c.preview = 'Kite and Co'; });
  script.titlePreview = 'A bottle for the long walk';
  const line = (text: string) => ({ speaker: 'NARRATOR (V.O.)', text });
  script.scenes = [
    { chapter: 0, slugline: 'EXT. HILL TRAIL - DAWN', action: 'She fills the bottle at a tap.', environment: 'ENV-TRAIL', characters: ['CH-WALKER', 'PROP-BOTTLE'], facts: [], shots: 1, lines: [line('Some walks are long.')] },
    { chapter: 1, slugline: 'EXT. HILL TRAIL - MORNING', action: 'She walks uphill with the bottle in her hand.', environment: 'ENV-TRAIL', characters: ['CH-WALKER', 'PROP-BOTTLE'], facts: ['F1'], shots: 1, lines: [line('This bottle holds five hundred millilitres of water.')] },
    { chapter: 2, slugline: 'EXT. HILL TRAIL - NOON', action: 'Close on the glass and the steel cap.', environment: 'ENV-TRAIL', characters: ['PROP-BOTTLE'], facts: ['F1'], shots: 1, lines: [line('It is made of borosilicate glass.')] },
    { chapter: 3, slugline: 'EXT. HILL TRAIL - EVENING', action: 'She drinks and smiles at the view.', environment: 'ENV-TRAIL', characters: ['CH-WALKER', 'PROP-BOTTLE'], facts: [], shots: 1, lines: [line('Kite and Co. For the long way home.')] },
  ];
  script.approved = false;
  run = approveScript(withScript(run, script));
  const specs: ShotSpec[] = [
    { key: '0.1', act: 'The walker fills a glass bottle at a tap on a dawn trail', chars: ['CH-WALKER', 'PROP-BOTTLE'], message: 'A walk begins' },
    { key: '1.1', act: 'The walker climbs the trail with the bottle in her hand', chars: ['CH-WALKER', 'PROP-BOTTLE'], message: 'Five hundred millilitres' },
    { key: '2.1', act: 'Close on the clear glass, the steel cap and beads of water', chars: ['PROP-BOTTLE'], message: 'Borosilicate glass' },
    { key: '3.1', act: 'The walker drinks from the bottle and looks at the evening view', chars: ['CH-WALKER', 'PROP-BOTTLE'], message: 'The long way home' },
  ];
  const drafts = draftsOf(specs, { 'CH-WALKER': 'Walker: woman about 35, green jacket, short dark hair', 'PROP-BOTTLE': 'Bottle: clear glass, steel cap' }, 'No factual claim');
  run = withShots(run, { ...shotsOf(run), drafts: drafts as never, cardDrawn: 'video', thumbnailShot: 1 });
  return { name: 'commercial', run, context: contextFromLibrary({ niches: [sampleNiche], structures: lib.structures, settings: { frameRules: lib.frameRules } }) };
};

const documentary = (): Film => {
  const sampleNiche = { ...niche, id: 'Science', name: 'Science' };
  const library = { ...lib, niches: [sampleNiche] };
  let run: Run = createRun('How a kite stays in the air', 'Science', 'step-by-step', library);
  Object.assign(run.brief, {
    promise: 'The viewer can say in one sentence why a kite flies.', audience: 'Curious adults and teenagers with no physics background.', lengthSeconds: '56', secondsPerShot: '8', productionFormat: 'documentary', aspectRatio: '16:9',
    narrationLanguage: 'English', onScreenText: 'key terms', narratorSetup: 'one narrator', narratorVoice: 'woman', visualStyle: 'observational documentary: natural light, long lenses, muted colours', tone: 'clear, curious',
    mustInclude: 'lift and drag, in plain words', mustAvoid: 'formulas', cardNarration: 'off', preferredSources: 'Wikipedia and a school physics text', titleCardSeconds: '8', bannerSeconds: '8', endCardSeconds: '8', filmLook: 'Teal',
  });
  run = approveBrief(run, library);
  run = withResearch(run, { question: 'Why does a kite fly?', sources: [{ id: 'S1', url: 'https://en.wikipedia.org/wiki/Kite', title: 'Kite, a general reference article', type: 'reference', why: 'How a kite works', tags: 'kite', checked: true }],
    facts: [{ id: 'F1', fact: 'A kite flies because moving air pushes on its surface and the line holds it against the wind.', sources: ['S1'], confidence: 'high', notes: '' }, { id: 'F2', fact: 'A kite needs wind or a pull on the line to keep a steady lift.', sources: ['S1'], confidence: 'medium', notes: '' }], disputed: [], doNotClaim: [], terms: [], show: [], openItems: [] });
  run = approveResearch(run);
  const bible = defaultBible(run);
  Object.assign(bible.basics, { title: 'How a Kite Stays in the Air', logline: 'A kite flier and a teacher explain lift and drag with a single kite on a field.', directorPersona: 'Quiet observer', directorPersonaPrompt: 'Observe from a distance, let the action finish before cutting, never push in for emotion.', projectType: 'explainer', commercialSubject: '', videoResolution: '1080p', projectLanguage: 'en', audienceAnalysis: 'People who have flown a kite and never asked why it flies.', projectGroup: 'Science', projectSubgroup: 'Everyday physics' });
  Object.assign(bible.dna, { directorMode: 'documentary', emotionalVector: 'restrained', pacingMode: 'slow_burn', characterEnergy: 'stoic', cameraBehavior: 'locked', editRhythm: 'invisible', lightingIntent: 'natural', notes: 'Let the kite do the talking.' });
  Object.assign(bible.universe, { universeName: 'The kite field', genre: 'documentary', tone: 'clear', era: 'today', rules: 'Say only what the sources say.' });
  Object.assign(bible.look, { styleReferences: 'quiet observational documentary', styleWeight: '0.4', midjourneyParams: '--ar 16:9' });
  bible.world = { personas: [{ id: 'quiet-observer', label: 'Quiet observer', summary: 'Watches from a distance', prompt: 'Observe from a distance, let the action finish before cutting, never push in for emotion.' }] };
  bible.places = [{ id: 'ENV-FIELD', name: 'Open field', description: 'A wide grass field with a steady breeze.', prompt: 'wide grass field, steady breeze, overcast sky', timeOfDay: 'day' }];
  bible.characters.push({ id: 'CH-ASHA', fields: { id: 'CH-ASHA', name: 'Asha', description: 'A teacher of about 40 in a blue coat.', prompt: 'woman about 40, blue coat, grey scarf', backstory: 'A physics teacher.', characterGoals: 'Explain lift simply.', characterArc: 'Steady.', personalityNotes: 'patient', voiceNotes: 'Woman, warm', speechStyle: 'plain words', gestureNotes: 'points at the sky', doDontRules: 'Do not use formulas.', designNotes: 'plain clothes', consistencyNotes: 'blue coat always', relationships: '', consistencyLocks: 'woman about 40; blue coat; grey scarf', lockStates: '', recognitionSignature: 'blue coat', baseReferenceMode: 'auto', baseAge: '40', outfits: '', ageVariants: '', characterPerspective: 'auto', characterBackground: 'auto', scaleReferenceNote: '', useNotesInPrompts: '', tags: 'teacher' } });
  bible.props = [{ id: 'PROP-KITE', type: 'prop', name: 'The kite', description: 'A red diamond kite with a long white tail.', prompt: 'red diamond kite, long white tail', propStatePrompt: 'in the air, line tight', brandingColorNotes: '', brandingApplicationPrompt: '', leaveOut: '' }];
  run = approveBible(withBible(run, bible));
  const script = startScript(run);
  script.chapters.forEach((c, i) => { c.title = ['The question', 'The wind', 'The line', 'The answer'][i] ?? `Part ${i + 1}`; c.preview = 'A kite on a field'; });
  script.titlePreview = 'Why a kite stays in the air';
  const line = (text: string) => ({ speaker: 'NARRATOR (V.O.)', text });
  script.scenes = [
    { chapter: 0, slugline: 'EXT. OPEN FIELD - DAY', action: 'Asha holds the kite and looks up.', environment: 'ENV-FIELD', characters: ['CH-ASHA', 'PROP-KITE'], facts: [], shots: 1, lines: [line('Why does a kite stay up?')] },
    { chapter: 1, slugline: 'EXT. OPEN FIELD - DAY', action: 'The kite lifts as the wind rises.', environment: 'ENV-FIELD', characters: ['PROP-KITE'], facts: ['F1'], shots: 3, lines: [line('Moving air pushes on its surface.'), line('The line holds it against the wind.'), line('Lift pulls it up while drag slows it down.')] },
    { chapter: 2, slugline: 'EXT. OPEN FIELD - DAY', action: 'The wind drops and the kite sinks.', environment: 'ENV-FIELD', characters: ['CH-ASHA', 'PROP-KITE'], facts: ['F2'], shots: 2, lines: [line('Without wind, or a pull on the line, the lift fades.'), line('The kite sinks when the pull ends.')] },
    { chapter: 3, slugline: 'EXT. OPEN FIELD - DAY', action: 'Asha runs and the kite climbs again.', environment: 'ENV-FIELD', characters: ['CH-ASHA', 'PROP-KITE'], facts: [], shots: 1, lines: [line('So a kite flies because the air keeps pushing.')] },
  ];
  script.approved = false;
  run = approveScript(withScript(run, script));
  const specs: ShotSpec[] = [
    { key: '0.1', act: 'Asha holds the red kite on a wide field and looks up', chars: ['CH-ASHA', 'PROP-KITE'], message: 'The question' },
    { key: '1.1', act: 'The red kite lifts as the wind rises over the field', chars: ['PROP-KITE'], message: 'Moving air pushes' },
    { key: '1.2', act: 'The kite line pulls tight against the wind', chars: ['PROP-KITE'], message: 'The line holds it' },
    { key: '1.3', act: 'The kite hangs high and steady in the sky, tail floating', chars: ['PROP-KITE'], message: 'Lift and drag' },
    { key: '2.1', act: 'The wind drops and the kite slowly sinks while Asha watches', chars: ['CH-ASHA', 'PROP-KITE'], message: 'No wind, no lift' },
    { key: '2.2', act: 'The kite settles onto the grass as Asha lowers the line', chars: ['CH-ASHA', 'PROP-KITE'], message: 'The pull ends' },
    { key: '3.1', act: 'Asha runs across the field and the kite climbs again', chars: ['CH-ASHA', 'PROP-KITE'], message: 'The air keeps pushing' },
  ];
  const drafts = draftsOf(specs, { 'CH-ASHA': 'Asha: woman about 40, blue coat, grey scarf', 'PROP-KITE': 'Kite: red diamond kite, white tail' }, '');
  for (const key of ['0.1', '3.1']) (drafts[key] as { sources: string }).sources = 'No factual claim';
  run = withShots(run, { ...shotsOf(run), drafts: drafts as never, cardDrawn: 'video', thumbnailShot: 1 });
  return { name: 'documentary', run, context: contextFromLibrary({ niches: [sampleNiche], structures: lib.structures, settings: { frameRules: lib.frameRules } }) };
};

/** The extra sample films (a commercial and a documentary). */
export const sampleFilms = (): Film[] => [commercial(), documentary()];
