// A finished 3D cartoon script ("Pip and the Moon Lantern", 120 seconds, 15 shots of 8 seconds) with EVERY field of the generator filled in.
// The field roundtrip test (fieldRoundtrip.test.ts) writes it as a package, reads it back through the importer and checks that each field the
// field guide calls `written` arrives on the project. When you mark a new field `written` in fieldGuide.ts, give it a value here.
import { approveBible, defaultBible, withBible } from './bible.ts';
import { approveBrief, createRun } from './brief.ts';
import { contextFromLibrary } from './checker/index.ts';
import { approveResearch, withResearch } from './research.ts';
import { approveScript, startScript, withScript } from './script.ts';
import { shotsOf, withShots } from './shots.ts';
import { formatAgeVariants, formatOutfits } from '../services/characterWardrobe.ts';
import { lib, niche } from './testRun.ts';
import type { Run } from './types.ts';

/** The run, with the brief, research, bible, script and shots approved or filled. */
export const cartoonRun = (): Run => {
  const cartoonNiche = { ...niche, id: 'Cartoon3D', name: '3D Cartoon' };
  const library = { ...lib, niches: [cartoonNiche], frameRules: lib.frameRules };
  let run: Run = createRun('Pip and the Moon Lantern: a small fox cub lights the village lantern before sunset', 'Cartoon3D', 'step-by-step', library);
  Object.assign(run.brief, {
    promise: 'A small kind act, done with friends, can light up a whole village.', audience: 'Children 4 to 8 and the grown-ups who watch with them.',
    lengthSeconds: '120', secondsPerShot: '8', productionFormat: 'animated-series', aspectRatio: '16:9', narrationLanguage: 'English',
    onScreenText: 'none', narratorSetup: 'narrator plus speaking characters', narratorVoice: 'woman',
    visualStyle: '3D cartoon: soft rounded shapes, glossy toy-like materials, warm saturated palette, gentle rim light', tone: 'warm, playful, gentle',
    mustInclude: 'three glow-seeds; the Moon Lantern lit at the end', mustAvoid: 'scary moments; any real brand', cardNarration: 'off',
    preferredSources: 'Wikipedia: Lantern', titleCardSeconds: '8', bannerSeconds: '8', endCardSeconds: '8', filmLook: 'Amber',
    videoResolution: '1080p', imageSize: '2K', chainLongShots: 'yes', musicVolume: '60', musicDuck: 'yes', musicFadeIn: '2', musicFadeOut: '3',
  });
  run = approveBrief(run, library);
  run = withResearch(run, { question: 'What makes a gentle lantern story for small children?', sources: [{ id: 'S1', url: 'https://en.wikipedia.org/wiki/Lantern', title: 'Lantern, a general reference article', type: 'reference', why: 'The look of a lantern', tags: 'lantern', checked: true }],
    facts: [{ id: 'F1', fact: 'A lantern is a portable light with a cover that shields the flame from wind.', sources: ['S1'], confidence: 'medium', notes: '' }], disputed: [], doNotClaim: [], terms: [], show: [], openItems: [] });
  run = approveResearch(run);
  // ---------- bible ----------
  const bible = defaultBible(run);
  Object.assign(bible.basics, {
    title: 'Pip and the Moon Lantern', logline: 'A small fox cub and his robot-bird friend gather three glow-seeds to light the village Moon Lantern before sunset.',
    directorPersona: 'None', directorPersonaPrompt: '', projectType: 'short', commercialSubject: '', videoResolution: '1080p', projectLanguage: 'en',
    audienceAnalysis: 'Children 4 to 8 who know fox, owl and robot toys; families watching together. They want gentle humour and a happy ending.',
    projectGroup: '3D Cartoon', projectSubgroup: 'Bedtime shorts',
  });
  Object.assign(bible.dna, { directorMode: 'comic', emotionalVector: 'tender', pacingMode: 'measured', characterEnergy: 'playful', cameraBehavior: 'gliding', editRhythm: 'motivated', lightingIntent: 'golden', notes: 'Always kind, never scary. Big eyes, big feelings, small stakes.' });
  Object.assign(bible.universe, { universeName: 'Whistle Woods', genre: 'gentle fantasy', subGenre: 'quest, friendship', tone: 'warm, playful', era: 'a timeless storybook village', coreConflict: 'The Moon Lantern is dark and sunset is close.', magicSystem: 'Glow-seeds shine when they are given with kindness.', technologyLevel: 'Wooden gadgets and one small robot bird', rules: 'Nothing scary happens. Every problem is solved by friends.', history: 'The Moon Lantern has lit the village every night for a hundred years.', lookNotes: 'Soft rounded toy-like 3D, warm light, saturated colours.' });
  const char = (id: string, extra: Record<string, string>) => ({ id, fields: { id, ...extra } as Record<string, string> });
  bible.characters.push(
    char('CH-PIP', { name: 'Pip', description: 'A small round fox cub of about eight years, orange fur, cream belly, big dark-tipped ears, a blue knitted scarf with a yellow star patch.',
      prompt: 'round orange fox cub, cream belly, big dark-tipped ears, blue knitted scarf with a yellow star patch, glossy 3D cartoon',
      backstory: 'Pip lives alone in a treehouse workshop and likes to fix things.', characterGoals: 'Light the Moon Lantern for the village.', characterArc: 'From worried to proud: Pip learns kindness is the light.',
      personalityNotes: 'curious, kind, a little impatient', voiceNotes: 'Boy, bright, quick', speechStyle: 'short excited sentences', gestureNotes: 'bounces on his toes when excited; ears droop when worried',
      doDontRules: 'Do keep the scarf star visible. Do not make Pip scared or angry.', designNotes: 'Soft round shapes, glossy fur, big eyes.', consistencyNotes: 'The scarf star is always on the left side.',
      relationships: 'Tilly: best friend (helper and map reader); Professor Hoot: neighbour (wise teacher)', consistencyLocks: 'round orange fox cub; cream belly; dark-tipped ears; blue star scarf',
      lockStates: 'dark-tipped ears = flexible', recognitionSignature: 'the yellow star on the blue scarf', baseReferenceMode: 'auto', baseAge: '8',
      outfits: formatOutfits([{ name: 'Lantern night cape', prompt: 'a short midnight-blue cape with tiny silver stars over the scarf', description: 'the lantern night in the square' }]),
      ageVariants: formatAgeVariants([{ label: 'Grown-up Pip', age: 30 }]), characterPerspective: 'full_body', characterBackground: 'white',
      scaleReferenceNote: 'Pip is as tall as the first ring of a lantern pole', useNotesInPrompts: 'true', tags: 'hero, fox' }),
    char('CH-TILLY', { name: 'Tilly', description: 'A tiny round robot bird, teal metal body, round glass eyes, small copper wings that whirr.',
      prompt: 'tiny round teal robot bird, round glass eyes, small copper wings, glossy 3D cartoon', backstory: 'Built by Pip from spare clocks and spoons.', characterGoals: 'Help Pip and keep him calm.', characterArc: 'Learns that she is brave too.',
      personalityNotes: 'cheerful, clever, a little bossy', voiceNotes: 'Girl, chirpy', speechStyle: 'chirpy, with a small beep now and then', gestureNotes: 'spins in the air when happy', doDontRules: 'Do keep her wings copper. Do not make her sad.',
      designNotes: 'A sphere with wings; eyes show feelings.', consistencyNotes: 'Copper wings always.', relationships: 'Pip: best friend (her inventor)', consistencyLocks: 'round teal body; round glass eyes; small copper wings',
      lockStates: '', recognitionSignature: 'whirring copper wings', baseReferenceMode: 'neutral', baseAge: '', outfits: '', ageVariants: '', characterPerspective: 'auto', characterBackground: 'auto', scaleReferenceNote: 'Tilly is the size of Pip\'s head', useNotesInPrompts: '', tags: 'helper, robot' }),
    char('CH-HOOT', { name: 'Professor Hoot', description: 'A plump grey owl with round gold glasses and a tiny green bow tie.',
      prompt: 'plump grey owl, round gold glasses, tiny green bow tie, glossy 3D cartoon', backstory: 'The village teacher, who loves riddles.', characterGoals: 'Teach Pip to think with his heart.', characterArc: 'Stays wise; gives the seed when Pip is kind.',
      personalityNotes: 'calm, wise, gently funny', voiceNotes: 'Man, deep and slow', speechStyle: 'slow, with a small hoot', gestureNotes: 'blinks slowly; tilts his head', doDontRules: 'Do keep the glasses on. Do not make him stern.',
      designNotes: 'Round body, big glasses.', consistencyNotes: 'Green bow tie always.', relationships: 'Pip: student (his best listener)', consistencyLocks: 'plump grey body; round gold glasses; green bow tie',
      lockStates: '', recognitionSignature: 'gold glasses', baseReferenceMode: 'auto', baseAge: '', outfits: '', ageVariants: '', characterPerspective: 'auto', characterBackground: 'auto', scaleReferenceNote: '', useNotesInPrompts: '', tags: 'mentor, owl' }),
  );
  bible.places = [
    { id: 'ENV-TREEHOUSE', name: 'Pip\'s treehouse workshop', description: 'A round wooden room high in an oak, full of clocks, spoons and gadgets.', prompt: 'round wooden treehouse workshop, warm lamps, clocks and spoons hanging', timeOfDay: 'sunrise', coverageZones: 'window ledge; workbench; rope ladder' },
    { id: 'ENV-MEADOW', name: 'Whistle Meadow', description: 'A bright meadow of singing flowers and bubbly puddles.', prompt: 'bright meadow with big singing flowers and bubbly puddles', timeOfDay: 'day' },
    { id: 'ENV-BRIDGE', name: 'Lantern Bridge', description: 'A little arched stone bridge with paper lanterns, over a quiet stream.', prompt: 'small arched stone bridge strung with paper lanterns over a stream', timeOfDay: 'day' },
    { id: 'ENV-HILL', name: 'Sleepy Hill', description: 'A round green hill with one tall tree, under a low orange sun.', prompt: 'round green hill with one tall tree under a low orange sun', timeOfDay: 'sunset' },
    { id: 'ENV-SQUARE', name: 'Lantern Square', description: 'The village square with the tall Moon Lantern in the middle.', prompt: 'village square with a tall glass Moon Lantern in the middle, evening sky', timeOfDay: 'sunset' },
  ];
  bible.props = [
    { id: 'PROP-LANTERN', type: 'prop', name: 'The Moon Lantern', description: 'A tall round glass lantern on a stone post.', prompt: 'tall round glass lantern on a stone post', propStatePrompt: 'dark at first, then glowing soft gold', brandingColorNotes: 'warm gold glass', brandingApplicationPrompt: 'no text on the glass', leaveOut: 'any text or logo' },
    { id: 'PROP-SEED', type: 'prop', name: 'Glow-seed', description: 'A small round seed that glows from inside.', prompt: 'small round glowing seed, soft gold light', propStatePrompt: 'glows brighter when held', brandingColorNotes: '', brandingApplicationPrompt: '' },
  ];
  Object.assign(bible.look, { styleReferences: 'soft toy-like 3D cartoon, bright storybook colours', styleWeight: '0.6', midjourneyParams: '--ar 16:9 --stylize 250', filmLook: 'Amber', filmLookIntensity: '40' });
  Object.assign(bible.moodboard, { 'Color Palette': 'warm orange, teal, midnight blue, lantern gold', 'Lighting': 'soft golden rim light, glowing seeds', 'Environment': 'storybook woods, round wooden rooms', 'Costume': 'knitted scarf, small cape' });
  bible.basics.directorPersona = 'warm-adventure';
  run = approveBible(withBible(run, bible));
  // ---------- script ----------
  const script = startScript(run);
  const titles = ['Morning', 'The plan', 'The quest', 'The light'];
  script.chapters.forEach((c: any, i: number) => { c.title = titles[i] ?? `Part ${i + 1}`; c.preview = ['A dark lantern', 'Three seeds', 'Songs and riddles', 'The village glows'][i] ?? ''; });
  script.titlePreview = 'A small fox and a big light';
  const NAR = 'NARRATOR (V.O.)';
  const L = (speaker: string, text: string) => ({ speaker, text });
  const scene = (chapter: number, slugline: string, action: string, environment: string, characters: string[], facts: string[], lines: any[]) => ({ chapter, slugline, action, environment, characters, facts, shots: lines.length, lines });
  script.scenes = [
    scene(0, 'INT. PIP\'S TREEHOUSE WORKSHOP - DAWN', 'Pip stretches and sees the dark Moon Lantern through the window.', 'ENV-TREEHOUSE', ['CH-PIP', 'PROP-LANTERN'], [], [
      L(NAR, 'In the Whistle Woods lived a little fox cub named Pip, who woke each morning with a big yawn.'),
      L('PIP', 'Oh no! The Moon Lantern is dark, and tonight the whole village needs it!')]),
    scene(1, 'INT. PIP\'S TREEHOUSE WORKSHOP - MORNING', 'Tilly shows a glowing map with three dots.', 'ENV-TREEHOUSE', ['CH-PIP', 'CH-TILLY', 'PROP-SEED'], ['F1'], [
      L('TILLY', 'Do not worry, Pip! We need three glow-seeds before the sun goes down.'),
      L('PIP', 'Then let us go! One seed, two seeds, three seeds, and home before sunset!')]),
    scene(2, 'EXT. WHISTLE MEADOW - DAY', 'Pip sings to the flowers to win the first seed.', 'ENV-MEADOW', ['CH-PIP', 'CH-TILLY', 'PROP-SEED'], [], [
      L('TILLY', 'The flowers are too loud, Pip! Sing back to them and they will share their glow-seed!'),
      L(NAR, 'Pip sang a silly song, the flowers giggled, and the first glow-seed floated into his paws.')]),
    scene(2, 'EXT. LANTERN BRIDGE - AFTERNOON', 'Professor Hoot asks a riddle; Pip answers with kindness.', 'ENV-BRIDGE', ['CH-PIP', 'CH-HOOT', 'PROP-SEED'], [], [
      L('PROFESSOR HOOT', 'What grows brighter when you give it away? Think carefully, little fox.'),
      L('PIP', 'Kindness! Here, Professor, you can have my last berry.')]),
    scene(3, 'EXT. SLEEPY HILL - SUNSET', 'Tilly carries Pip up the hill as the sun sinks.', 'ENV-HILL', ['CH-PIP', 'CH-TILLY', 'PROP-SEED'], [], [
      L(NAR, 'The third seed sat at the top of Sleepy Hill, but the sun was sinking fast.'),
      L('TILLY', 'Hop on my back, Pip! We will fly up together!')]),
    scene(3, 'EXT. LANTERN SQUARE - DUSK', 'The three seeds light the Moon Lantern and the village glows.', 'ENV-SQUARE', ['CH-PIP', 'CH-TILLY', 'CH-HOOT', 'PROP-LANTERN', 'PROP-SEED'], [], [
      L(NAR, 'Back home, three glow-seeds shimmered inside the Moon Lantern, and it blinked once, twice, then shone!'),
      L(NAR, 'That night the whole village glowed, and Pip learned that small kindnesses make the biggest light.')]),
  ];
  script.approved = false;
  run = approveScript(withScript(run, script));
  // ---------- shots ----------
  const LOCK: Record<string, string> = { 'CH-PIP': 'Pip: round orange fox cub, dark-tipped ears, blue scarf with yellow star patch', 'CH-TILLY': 'Tilly: round teal body, round glass eyes, small copper wings', 'CH-HOOT': 'Professor Hoot: plump grey body, round gold glasses, green bow tie' };
  type Spec = { key: string; act: string; chars: string[]; keyMessage: string; angle: string; shotType: string; lighting: string; camera: string; lens: string; yaw: number; pitch: number; move: string; move2?: string; motion: string;
    music?: string; sfx: string; transition: string; focus: string; stab: string; pace: string; comp: string; weather: string; eye: string; side: string; focal: string; ap: string; dist: string; audio: string; speaker?: string; voiceSource: string };
  const specs: Spec[] = [
    { key: '0.1', act: 'Pip yawns and stretches on a bright treehouse window ledge at dawn', chars: ['CH-PIP'], keyMessage: 'Meet Pip', angle: 'wide, eye level', shotType: 'establishing', lighting: 'sunrise', camera: 'auto', lens: '24mm', yaw: 0, pitch: 0, move: 'crane-up', move2: 'dolly-in', motion: 'slow rise to the window, then ease toward Pip', music: 'light plucked strings, morning', sfx: 'birdsong, soft wind', transition: 'CROSS_FADE', focus: 'deep', stab: 'gimbal', pace: 'slow', comp: 'rule_of_thirds', weather: 'clear', eye: 'away', side: 'left', focal: '24', ap: '4', dist: '6', audio: 'narration-only', voiceSource: 'auto' },
    { key: '0.2', act: 'Pip stares at the dark Moon Lantern far away, ears drooping', chars: ['CH-PIP', 'PROP-LANTERN'], keyMessage: 'The lantern is dark', angle: 'medium close-up, slightly low', shotType: 'medium_closeup', lighting: 'natural', camera: 'auto', lens: '50mm', yaw: 10, pitch: 5, move: 'zoom-in', motion: 'gentle push on Pip, then focus pulls to the lantern', sfx: 'a small worried gulp', transition: 'CROSS_FADE', focus: 'rack-subject', stab: 'locked', pace: 'steady', comp: 'layered_depth', weather: 'clear', eye: 'at_subject', side: 'left', focal: '50', ap: '2.8', dist: '2', audio: 'dialogue-only', speaker: 'CH-PIP', voiceSource: 'model' },
    { key: '1.1', act: 'Tilly whirrs over a glowing map with three bright dots on the workbench', chars: ['CH-PIP', 'CH-TILLY', 'PROP-SEED'], keyMessage: 'Three seeds before sunset', angle: 'two-shot, over the map', shotType: 'two_shot', lighting: 'practical', camera: 'auto', lens: '35mm', yaw: -15, pitch: -10, move: 'orbit', motion: 'quarter orbit around the map', music: 'curious marimba, bouncy', sfx: 'whirr of tiny wings, map hum', transition: 'SWIPE_LEFT', focus: 'shallow', stab: 'subtle-handheld', pace: 'steady', comp: 'frame_within_frame', weather: 'clear', eye: 'down', side: 'center', focal: '35', ap: '2', dist: '1.2', audio: 'dialogue-only', speaker: 'CH-TILLY', voiceSource: 'model' },
    { key: '1.2', act: 'Pip grabs his scarf and runs out the door with Tilly flying beside him', chars: ['CH-PIP', 'CH-TILLY'], keyMessage: 'Off they go', angle: 'wide tracking, eye level', shotType: 'wide', lighting: 'golden', camera: 'auto', lens: '28mm', yaw: 0, pitch: 0, move: 'follow-shot', motion: 'camera follows them out of the door', sfx: 'quick footsteps, a happy beep', transition: 'WHIP_PAN', focus: 'deep', stab: 'gimbal', pace: 'brisk', comp: 'leading_lines', weather: 'clear', eye: 'away', side: 'left', focal: '28', ap: '5.6', dist: '5', audio: 'dialogue-only', speaker: 'CH-PIP', voiceSource: 'model' },
    { key: '2.1', act: 'Pip sings with big open mouth to rows of giant singing flowers in a meadow', chars: ['CH-PIP', 'CH-TILLY'], keyMessage: 'Sing back to the flowers', angle: 'low angle, flowers towering', shotType: 'low_angle', lighting: 'natural', camera: 'auto', lens: '24mm', yaw: 0, pitch: 12, move: 'crane-down', motion: 'crane drops from the flowers to Pip', music: 'cheerful flute and claps', sfx: 'flower choir humming, bubbling puddles', transition: 'CROSS_FADE', focus: 'deep', stab: 'gimbal', pace: 'steady', comp: 'symmetrical', weather: 'clear', eye: 'up', side: 'center', focal: '24', ap: '8', dist: '8', audio: 'dialogue-only', speaker: 'CH-TILLY', voiceSource: 'model' },
    { key: '2.2', act: 'A glow-seed floats out of a bubble into Pip\'s paws, flowers giggling behind him', chars: ['CH-PIP', 'PROP-SEED'], keyMessage: 'The first glow-seed', angle: 'close-up on paws and seed', shotType: 'closeup', lighting: 'fantasy', camera: 'auto', lens: '85mm', yaw: 0, pitch: -5, move: 'dolly-in', motion: 'slow push to the glowing seed', sfx: 'sparkle chime, giggles', transition: 'DIP_TO_WHITE', focus: 'shallow', stab: 'locked', pace: 'slow', comp: 'centered', weather: 'clear', eye: 'down', side: 'center', focal: '85', ap: '1.8', dist: '0.8', audio: 'narration-only', voiceSource: 'auto' },
    { key: '3.1', act: 'Professor Hoot perches on the lantern-strung bridge rail and tilts his head', chars: ['CH-HOOT', 'CH-PIP'], keyMessage: 'A riddle for Pip', angle: 'over the shoulder, from Pip', shotType: 'ots', lighting: 'golden', camera: 'auto', lens: '50mm', yaw: 20, pitch: 0, move: 'pan-right', motion: 'slow pan from Pip to the owl', music: 'warm cello, wise and slow', sfx: 'stream trickle, paper lanterns rustle', transition: 'CROSS_FADE', focus: 'rack-subject', stab: 'locked', pace: 'slow', comp: 'rule_of_thirds', weather: 'overcast', eye: 'at_subject', side: 'left', focal: '50', ap: '2.8', dist: '2.5', audio: 'dialogue-only', speaker: 'CH-HOOT', voiceSource: 'model' },
    { key: '3.2', act: 'Pip offers a berry to the owl; a second glow-seed pops out', chars: ['CH-PIP', 'CH-HOOT', 'PROP-SEED'], keyMessage: 'Kindness lights the seed', angle: 'medium two-shot', shotType: 'two_shot', lighting: 'soft_mist', camera: 'auto', lens: '35mm', yaw: -10, pitch: 0, move: 'truck-left', motion: 'slow sideways drift', sfx: 'warm hoot, sparkle chime', transition: 'FADE_TO_WHITE', focus: 'soft', stab: 'subtle-handheld', pace: 'steady', comp: 'golden_ratio', weather: 'haze', eye: 'direct', side: 'center', focal: '35', ap: '2.8', dist: '1.8', audio: 'dialogue-only', speaker: 'CH-PIP', voiceSource: 'model' },
    { key: '4.1', act: 'Low orange sun over Sleepy Hill, tiny Pip and Tilly below', chars: ['CH-PIP', 'CH-TILLY'], keyMessage: 'Time is running out', angle: 'extreme wide, high angle', shotType: 'extreme_wide', lighting: 'sunset', camera: 'auto', lens: '20mm', yaw: 0, pitch: 15, move: 'aerial-descent', motion: 'gentle drop from the sky toward the hill', music: 'rising strings, hopeful', sfx: 'wind in grass, a distant bell', transition: 'CROSS_FADE', focus: 'deep', stab: 'gimbal', pace: 'slow', comp: 'layered_depth', weather: 'clear', eye: 'up', side: 'right', focal: '20', ap: '8', dist: '30', audio: 'narration-only', voiceSource: 'auto' },
    { key: '4.2', act: 'Pip rides on Tilly\'s back, flying up the hill', chars: ['CH-PIP', 'CH-TILLY'], keyMessage: 'Fly together', angle: 'tracking, three-quarter front', shotType: 'tracking', lighting: 'sunset', camera: 'auto', lens: '28mm', yaw: 25, pitch: 5, move: 'follow-shot', move2: 'pull-back-reveal', motion: 'follow, then pull back to reveal the whole hill', sfx: 'whirring wings, whoosh', transition: 'ZOOM_IN', focus: 'deep', stab: 'strong-handheld', pace: 'fast', comp: 'leading_lines', weather: 'clear', eye: 'away', side: 'right', focal: '28', ap: '4', dist: '10', audio: 'dialogue-only', speaker: 'CH-TILLY', voiceSource: 'model' },
    { key: '5.1', act: 'Three glow-seeds light the Moon Lantern, shining gold', chars: ['CH-PIP', 'CH-TILLY', 'PROP-LANTERN'], keyMessage: 'The lantern shines', angle: 'wide, slightly low', shotType: 'wide', lighting: 'volumetric', camera: 'auto', lens: '24mm', yaw: 0, pitch: 8, move: 'pedestal-up', motion: 'camera rises with the light', music: 'glowing choir and bells, joyful', sfx: 'three chimes, a soft whoomp as the light blooms', transition: 'CROSS_FADE', focus: 'deep', stab: 'gimbal', pace: 'slow', comp: 'symmetrical', weather: 'clear', eye: 'up', side: 'center', focal: '24', ap: '5.6', dist: '12', audio: 'narration-only', voiceSource: 'auto' },
    { key: '5.2', act: 'The whole village glows; Pip in his night cape hugs Tilly under the golden lantern', chars: ['CH-PIP', 'CH-TILLY', 'PROP-LANTERN'], keyMessage: 'Small kindness, big light', angle: 'medium close-up, warm', shotType: 'medium_closeup', lighting: 'golden', camera: 'auto', lens: '50mm', yaw: 0, pitch: 0, move: 'dolly-out', motion: 'slow pull away to show the glowing village', sfx: 'happy hum, a last chime', transition: 'FADE_TO_BLACK', focus: 'shallow', stab: 'locked', pace: 'very-slow', comp: 'centered', weather: 'clear', eye: 'direct', side: 'center', focal: '50', ap: '2', dist: '2', audio: 'narration-only', voiceSource: 'auto' },
  ];
  const drafts: Record<string, any> = {};
  for (const sp of specs) {
    const locks = sp.chars.filter((c) => LOCK[c]).map((c) => LOCK[c]).join('; ');
    const night = sp.key === '5.2';
    drafts[sp.key] = {
      action: sp.act, prompt: `3D cartoon: ${sp.act}. ${locks}`, keyMessage: sp.keyMessage, cameraAngle: sp.angle, shotType: sp.shotType, lighting: sp.lighting, camera: sp.camera, lens: sp.lens,
      yaw: sp.yaw, pitch: sp.pitch, motionPrompt: sp.motion, movement: sp.move, music: sp.music ?? '', sfx: sp.sfx, transition: sp.transition, sources: 'No factual claim.',
      movement2: sp.move2 ?? '', focus: sp.focus, stability: sp.stab, pace: sp.pace, continuity: ['0.2', '1.2', '2.2', '3.2', '4.2', '5.2'].includes(sp.key) ? 'on' : '',
      persona: 'warm-adventure', dna: 'pacingMode: measured, characterEnergy: playful', triggers: 'glossy fur, warm rim light', voiceSource: sp.voiceSource, transitionSeconds: sp.key === '5.2' ? '2.5' : '1.5',
      outfits: night ? 'Pip = Lantern night cape' : '', cast: sp.chars.join(', '), voice: sp.speaker ?? '', leaveOut: 'text, logos, scary shadows',
      composition: sp.comp, weather: sp.weather, eyeline: sp.eye, screenSide: sp.side, focalLength: sp.focal, aperture: sp.ap, focusDistance: sp.dist, audioPolicy: sp.audio, videoResolution: '1080p', clipSeconds: '8',
      filmLookOverride: sp.key === '5.1' ? 'strength 90 | lantern glow' : '',
    };
  }
  run = withShots(run, { ...shotsOf(run), drafts, cardDrawn: 'video', thumbnailShot: 3 });
  return run;
};

/** The checker's context for the cartoon fixture (its own niche). */
const cartoonNiche = { ...niche, id: 'Cartoon3D', name: '3D Cartoon' };
export const cartoonContext = () => contextFromLibrary({ niches: [cartoonNiche], structures: lib.structures, settings: { frameRules: lib.frameRules } });
