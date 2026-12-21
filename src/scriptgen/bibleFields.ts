// The fields of the production bible: their keys (the keys of 3_Production_Bible.md), labels and what they hold. Plain data only.

import { VIDEO_RESOLUTION_LADDER } from '../config/videoResolutionLadder.ts';
import { SCRIPT_LANGUAGES } from '../services/narratorSuggestion.ts';

export type BibleFieldKind = 'text' | 'long' | 'select';
export type BibleFieldDef = { key: string; label: string; kind: BibleFieldKind; options?: string[]; help: string; required?: boolean };

/** The script length types and commercial subjects of the app (ScriptLength in src/types.ts, src/data/commercialSubjects.ts). */
export const SCRIPT_LENGTHS = ['teaser', 'trailer', 'short', 'feature', 'commercial', 'micro-drama', 'reelshort', 'explainer', 'documentary-treatment', 'audiobook', 'series-pilot', 'social-short'];
export const COMMERCIAL_SUBJECT_IDS = ['product', 'fashion', 'food', 'sports', 'automotive', 'real-estate'];

export const BASICS_FIELDS: BibleFieldDef[] = [
  { key: 'title', label: 'Title', kind: 'text', required: true, help: 'Three to ten words.' },
  { key: 'logline', label: 'Logline', kind: 'long', required: true, help: 'Two lines: what the film is and what happens.' },
  { key: 'directorPersona', label: 'Director persona', kind: 'text', help: 'None unless you want one.' },
  { key: 'directorPersonaPrompt', label: 'Director persona prompt', kind: 'long', help: 'Only when a persona is set.' },
  { key: 'selectedStyle', label: 'Selected style', kind: 'long', required: true, help: 'The look, the aspect ratio, the palette and the light. Starts from the brief.' },
  { key: 'productionFormat', label: 'Production format', kind: 'text', required: true, help: 'One of the app\'s sixteen formats. Starts from the brief.' },
  { key: 'projectType', label: 'Script length type', kind: 'select', options: SCRIPT_LENGTHS, help: 'The Script page\'s length setting. Starts from the production format; change it when the film is another kind.' },
  { key: 'commercialSubject', label: 'Commercial subject', kind: 'select', options: ['', ...COMMERCIAL_SUBJECT_IDS], help: 'Only for a commercial: adds one camera guide line to the Director. Empty for any other film.' },
  { key: 'videoResolution', label: 'Video resolution', kind: 'select', options: ['', ...VIDEO_RESOLUTION_LADDER], help: 'Optional. The size every shot is filmed at (480p to 2160p) unless a shot names its own. Empty: the engines own size. An engine that cannot make it uses the nearest.' },
  { key: 'projectLanguage', label: 'Project language', kind: 'select', options: ['', ...SCRIPT_LANGUAGES.map((language) => language.code)], help: 'The language of the film as a short code (en, hi, bn, pa, gu, ta, te, kn, ml). Starts from the narration language of the brief. The narrator voice suggestion starts from it. Empty: the app reads it from the narrated lines.' },
  { key: 'audienceAnalysis', label: 'Audience analysis', kind: 'long', help: 'Optional. Who watches, what they already know, what they want, in a few lines.' },
  { key: 'plotBeats', label: 'Plot beats', kind: 'long', help: 'Optional. Filled from the chapters of the script unless you write it here.' },
  { key: 'projectGroup', label: 'Project group', kind: 'text', help: 'Where the project is filed in the app. Starts from the niche.' },
  { key: 'projectSubgroup', label: 'Project subgroup', kind: 'text', help: 'Optional.' },
];

export const MOODBOARD_KEYS = ['Color Palette', 'Lighting', 'Composition', 'Environment', 'Set Design', 'Architecture', 'Character Design', 'Costume', 'Hair & Makeup', 'Sound Design', 'Music', 'VFX', 'Editing', 'World Building', 'Uncategorized'];

export const UNIVERSE_FIELDS: BibleFieldDef[] = [
  { key: 'universeName', label: 'Universe name', kind: 'text', help: 'The world\'s name.' },
  { key: 'genre', label: 'Genre', kind: 'text', help: 'A word for how the film feels. Not "family" or "kids".' },
  { key: 'subGenre', label: 'Story blend', kind: 'text', help: 'Optional. How the story is built, as a few words separated by commas (heist, slow-burn mystery).' },
  { key: 'tone', label: 'Tone', kind: 'text', help: 'Three words at most.' },
  { key: 'era', label: 'Era', kind: 'text', help: 'When and where.' },
  { key: 'coreConflict', label: 'Core conflict', kind: 'long', help: 'What the story turns on.' },
  { key: 'magicSystem', label: 'Magic system', kind: 'long', help: 'What is impossible and what is not.' },
  { key: 'technologyLevel', label: 'Technology level', kind: 'text', help: 'What tools exist.' },
  { key: 'rules', label: 'Rules', kind: 'long', help: 'How the world works: things a shot can obey or break. Not rules about what shots show.' },
  { key: 'history', label: 'History', kind: 'long', help: 'The background a shot may lean on.' },
  { key: 'mapLegend', label: 'Map legend', kind: 'text', help: 'Only if there is a map.' },
  { key: 'lookStyleIds', label: 'Look style ids', kind: 'text', help: 'Leave empty unless you know the app\'s ids.' },
  { key: 'lookNotes', label: 'Look notes', kind: 'long', help: 'Palette, light and what is never shown. Say how the film looks; keep text rules out.' },
];

// The World page's lists (APP-273): regions of the map, factions, places of the world, lore details and looks of the world. Every row is a record of text; `select` fields hold an id of the app.
export const REGION_KINDS = ['continent', 'kingdom', 'city', 'wildlands', 'landmark', 'sea', 'route'];
export const PLACE_TYPES = ['region', 'city', 'dungeon', 'settlement', 'frontier', 'sanctuary'];
export const LORE_CATEGORIES = ['title', 'place', 'object', 'power', 'technology', 'faith', 'creature', 'concept', 'slang', 'event'];

export const REGION_FIELDS: BibleFieldDef[] = [
  { key: 'name', label: 'Region name', kind: 'text', required: true, help: 'Unique among the regions.' },
  { key: 'kind', label: 'Kind', kind: 'select', options: REGION_KINDS, required: true, help: '' },
  { key: 'summary', label: 'Why it matters', kind: 'long', help: '' },
  { key: 'climate', label: 'Climate', kind: 'text', help: '' },
  { key: 'terrain', label: 'Terrain', kind: 'text', help: '' },
  { key: 'notes', label: 'Notes', kind: 'long', help: '' },
];
export const FACTION_FIELDS: BibleFieldDef[] = [
  { key: 'name', label: 'Faction name', kind: 'text', required: true, help: 'Unique among the factions.' },
  { key: 'archetype', label: 'Archetype', kind: 'text', help: 'For example order, guild, rebels, court.' },
  { key: 'influence', label: 'Influence', kind: 'text', help: '' },
  { key: 'leader', label: 'Leader', kind: 'text', help: '' },
  { key: 'baseRegionId', label: 'Base region', kind: 'text', help: 'The name of a region above, or empty.' },
  { key: 'agenda', label: 'Agenda', kind: 'long', help: '' },
  { key: 'beliefs', label: 'Beliefs', kind: 'long', help: '' },
  { key: 'allies', label: 'Allies', kind: 'text', help: '' },
  { key: 'rivals', label: 'Rivals', kind: 'text', help: '' },
  { key: 'notes', label: 'Visual identity', kind: 'long', help: 'Colours, emblems, dress.' },
];
export const SPOT_FIELDS: BibleFieldDef[] = [
  { key: 'name', label: 'Place name', kind: 'text', required: true, help: 'A place of the world (lore), not a shootable set: those are in Places.' },
  { key: 'containerType', label: 'Type', kind: 'select', options: PLACE_TYPES, required: true, help: '' },
  { key: 'linkedRegionId', label: 'Region', kind: 'text', help: 'The name of a region above, or empty.' },
  { key: 'biome', label: 'Biome', kind: 'text', help: '' },
  { key: 'mood', label: 'Mood', kind: 'text', help: '' },
  { key: 'purpose', label: 'Used for', kind: 'text', help: '' },
  { key: 'description', label: 'What it feels like', kind: 'long', help: '' },
  { key: 'hazards', label: 'Hazards', kind: 'long', help: '' },
  { key: 'resources', label: 'Resources', kind: 'long', help: '' },
  { key: 'notes', label: 'Set design notes', kind: 'long', help: '' },
];
export const WORLD_LOOK_FIELDS: BibleFieldDef[] = [
  { key: 'label', label: 'Look name', kind: 'text', required: true, help: 'Unique among the looks.' },
  { key: 'prompt', label: 'Style text', kind: 'long', required: true, help: 'The look in words an image model follows: palette, light, materials.' },
  { key: 'avoid', label: 'Never show', kind: 'text', help: 'Comma-separated things that must never appear with this look.' },
];
export const GLOSSARY_EXTRA_FIELDS: BibleFieldDef[] = [
  { key: 'category', label: 'Type', kind: 'select', options: ['', ...LORE_CATEGORIES], help: '' },
  { key: 'details', label: 'Details', kind: 'long', help: 'Origin, who uses it, what it means for the story.' },
  { key: 'visualCue', label: 'On-screen look', kind: 'long', help: 'How it looks on screen, written so it can go into an image prompt.' },
  { key: 'usage', label: 'Example line', kind: 'text', help: 'A line of dialogue or narration that uses the term.' },
];
export const PERSONA_FIELDS: BibleFieldDef[] = [
  { key: 'id', label: 'Persona id', kind: 'text', required: true, help: 'Lowercase with hyphens. A project persona, picked by id in the Director Persona lists.' },
  { key: 'label', label: 'Name', kind: 'text', required: true, help: '' },
  { key: 'summary', label: 'Summary', kind: 'text', help: 'One line.' },
  { key: 'prompt', label: 'Persona prompt', kind: 'long', required: true, help: 'How this director shoots, in words a model follows.' },
];
export const STACK_FIELDS: BibleFieldDef[] = [
  { key: 'label', label: 'Stack name', kind: 'text', required: true, help: 'A saved set of choices the Director can apply at once.' },
  { key: 'directorPersonaId', label: 'Director persona id', kind: 'text', help: 'An id of the editor, or one of your personas above.' },
  { key: 'cameraPresetId', label: 'Camera', kind: 'text', help: 'A camera preset id, or empty.' },
  { key: 'lensPresetId', label: 'Lens', kind: 'text', help: 'A lens preset id, or empty.' },
  { key: 'lightingPresetId', label: 'Lighting', kind: 'text', help: 'A lighting preset id, or empty.' },
];
export const WORLD_LISTS = { regions: REGION_FIELDS, factions: FACTION_FIELDS, spots: SPOT_FIELDS, looks: WORLD_LOOK_FIELDS, personas: PERSONA_FIELDS, stacks: STACK_FIELDS } as const;
export type WorldListKey = keyof typeof WORLD_LISTS;

export const LOOK_FIELDS: BibleFieldDef[] = [
  { key: 'styleReferences', label: 'Style references', kind: 'text', help: 'Only if you gave them.' },
  { key: 'styleWeight', label: 'Style weight', kind: 'text', help: 'Only if you gave it.' },
  { key: 'midjourneyParams', label: 'Midjourney parameters', kind: 'text', help: 'Only if you gave them.' },
];

/**
 * The optional film look of the project (APP-239): written as the block 9a, Film look, after the first block of section 9, and only when
 * one of these keys is filled. A value is a film look id or the name shown in the editor. The importer reads these keys and leaves out a
 * name it does not know; the checker warns about it exactly as the importer reports it.
 */
export const FILM_LOOK_FIELDS: BibleFieldDef[] = [
  { key: 'filmLook', label: 'Film look', kind: 'text', help: 'One complete look, such as Amber. Leave every film look key empty when the brief asks for none.' },
  { key: 'filmLookSecondary', label: 'Second look', kind: 'text', help: 'Optional, lighter. Needs a film look.' },
  { key: 'filmLookSecondaryShare', label: 'Second look share', kind: 'text', help: '10 to 50 (percent of the blend). Needs a second look.' },
  { key: 'filmLookLayers', label: 'Layers', kind: 'text', help: 'Palettes, atmosphere, film, tonal or optical looks, separated by semicolons: Mist; Light Leak.' },
  { key: 'filmLookIntensity', label: 'Strength', kind: 'text', help: '0 to 100; 50 is balanced. Only if you gave a strength.' },
  { key: 'filmLookLocked', label: 'Locked', kind: 'text', help: 'yes or no. no unless you asked for a lock.' },
  { key: 'filmLookSceneAdapt', label: 'Adapt to the scene', kind: 'text', help: 'yes or no. no unless you asked for it.' },
];

export const DNA_FIELDS: BibleFieldDef[] = [
  { key: 'directorMode', label: 'Director mode', kind: 'select', options: ['intimate', 'prestige', 'kinetic', 'dreamlike', 'documentary', 'comic', 'product_hero'], required: true, help: 'The overall style of direction.' },
  { key: 'emotionalVector', label: 'Emotional vector', kind: 'select', options: ['restrained', 'tender', 'charged', 'anxious', 'triumphant'], required: true, help: 'Where the feeling goes.' },
  { key: 'pacingMode', label: 'Pacing', kind: 'select', options: ['slow_burn', 'measured', 'urgent', 'hyper_cut'], required: true, help: 'How fast it moves.' },
  { key: 'characterEnergy', label: 'Character energy', kind: 'select', options: ['stoic', 'playful', 'authoritative', 'chaotic', 'vulnerable', 'magnetic'], required: true, help: 'How the characters carry themselves.' },
  { key: 'cameraBehavior', label: 'Camera behaviour', kind: 'select', options: ['locked', 'gliding', 'handheld', 'aggressive'], required: true, help: 'How the camera moves.' },
  { key: 'editRhythm', label: 'Edit rhythm', kind: 'select', options: ['invisible', 'motivated', 'music_led', 'trailer'], required: true, help: 'How the cuts feel.' },
  { key: 'lightingIntent', label: 'Lighting intent', kind: 'select', options: ['natural', 'contrast', 'golden', 'neon', 'studio'], required: true, help: 'The light.' },
  { key: 'notes', label: 'Notes', kind: 'long', help: 'The one or two rules that matter most. Rules about what shots show go here.' },
];

export const TIMES_OF_DAY = ['auto', 'day', 'night', 'sunset', 'sunrise'];

export const CHARACTER_FIELDS: BibleFieldDef[] = [
  { key: 'id', label: 'Code', kind: 'text', required: true, help: 'CH-NAME for a person or creature, DV-NAME for a deity. Given by the app.' },
  { key: 'name', label: 'Name', kind: 'text', required: true, help: 'Unique across the bible.' },
  { key: 'description', label: 'Description', kind: 'long', required: true, help: 'Who they are and how they look.' },
  { key: 'prompt', label: 'Reference prompt', kind: 'long', required: true, help: 'One character alone on a plain background, no bystanders or creatures behind.' },
  { key: 'backstory', label: 'Backstory', kind: 'long', help: 'Say whether the figure is traditional, historical or invented for this film.' },
  { key: 'characterGoals', label: 'Goals', kind: 'long', help: 'What they want.' },
  { key: 'characterArc', label: 'Arc', kind: 'long', help: 'How they change.' },
  { key: 'personalityNotes', label: 'Personality', kind: 'long', help: '' },
  { key: 'voiceNotes', label: 'Voice notes', kind: 'long', help: 'Start with Man, Woman, Boy or Girl, then the voice.' },
  { key: 'speechStyle', label: 'Speech style', kind: 'text', help: 'Two to four short descriptors separated by commas.' },
  { key: 'gestureNotes', label: 'Gestures', kind: 'long', help: '' },
  { key: 'doDontRules', label: 'Do and don\'t rules', kind: 'long', help: 'What they say or never say; what a felt-but-unseen presence must not look like.' },
  { key: 'designNotes', label: 'Design notes', kind: 'long', help: 'Costume and look details.' },
  { key: 'consistencyNotes', label: 'Consistency notes', kind: 'long', help: '' },
  { key: 'relationships', label: 'Relationships', kind: 'long', help: 'Who they are to the other characters, as "Name: kind (optional note)" separated by semicolons, for example "Bolt: best friend (rides on her shoulder); Ana: student". Use names of characters in this bible; leave empty when there is nothing to say.' },
  { key: 'consistencyLocks', label: 'Consistency locks', kind: 'long', help: 'Short, literal details that must not change, separated by semicolons. Step 4 repeats them in every shot.' },
  { key: 'lockStates', label: 'Lock states', kind: 'long', help: 'Optional. How strict each lock is, as "lock = state" separated by semicolons; state is locked (the default), flexible, scene-dependent or not applicable, for example "red scarf = scene-dependent". Flexible and not applicable locks need not be repeated in shot prompts.' },
  { key: 'recognitionSignature', label: 'Recognition signature', kind: 'text', help: 'Optional. One short line: what makes the character recognisable at a glance. It goes first among the identity details of every picture prompt.' },
  { key: 'baseReferenceMode', label: 'Base reference mode', kind: 'select', options: ['auto', 'neutral', 'outfit'], help: 'What the base picture wears: neutral (a plain base layer, for a person who changes costumes), outfit (the look as described, for creatures, uniforms and armour), or auto.' },
  { key: 'baseAge', label: 'Base age', kind: 'text', help: 'A number. Every age word in the description must agree with it.' },
  { key: 'outfits', label: 'Outfits', kind: 'long', help: 'Optional. The costumes the film needs, as "Name = what is worn | when: optional note" separated by semicolons, for example "Festival wrap = saffron cotton wrap, brass bracelets | when: the kite scene". Only the clothes; one per distinct costume in the script, at most 3. Empty when the character wears one look.' },
  { key: 'ageVariants', label: 'Age variants', kind: 'text', help: 'Optional. The same character at other ages, as "Label = age" separated by semicolons, for example "Child = 8; Elder = 72". Only when the film shows the character at another age; the base age is not repeated.' },
  { key: 'characterPerspective', label: 'Perspective', kind: 'select', options: ['auto', 'close_up', 'full_body', 'side', 'profile_full', 'back'], help: 'How the reference picture is framed. auto unless the character needs a particular view.' },
  { key: 'characterBackground', label: 'Background', kind: 'select', options: ['auto', 'white', 'black', 'green', 'natural'], help: 'The background of the reference picture. auto unless the look needs a studio colour.' },
  { key: 'scaleReferenceNote', label: 'Scale note', kind: 'long', help: 'Optional. How big the character is: height, proportions, or a comparison object ("a head taller than the door frame"). Used when a shot must show size.' },
  { key: 'useNotesInPrompts', label: 'Use notes in prompts', kind: 'select', options: ['', 'true', 'false'], help: 'Leave empty for the default of the editor (off). true puts the rules, gestures, personality and design notes into every picture and video prompt of this character.' },
  { key: 'tags', label: 'Tags', kind: 'text', help: 'Lowercase, hyphens, separated by commas.' },
  { key: 'elevenLabsVoiceId', label: 'ElevenLabs voice id', kind: 'text', help: 'Leave empty; it is fetched in the app.' },
  { key: 'elevenLabsModelId', label: 'ElevenLabs model id', kind: 'text', help: 'Leave empty.' },
  { key: 'elevenLabsOutputFormat', label: 'ElevenLabs output format', kind: 'text', help: 'Leave empty.' },
];
export const CHARACTER_KEYS = CHARACTER_FIELDS.map((field) => field.key);
/** The fields a person normally edits; the rest are shown under "More". */
export const CHARACTER_MAIN_KEYS = ['name', 'description', 'prompt', 'backstory', 'voiceNotes', 'speechStyle', 'doDontRules', 'consistencyLocks', 'baseAge', 'outfits'];

export const PROP_FIELDS: BibleFieldDef[] = [
  { key: 'name', label: 'Name', kind: 'text', required: true, help: 'Unique across the bible.' },
  { key: 'type', label: 'Type', kind: 'select', options: ['prop', 'product'], required: true, help: '' },
  { key: 'description', label: 'Description', kind: 'long', required: true, help: '' },
  { key: 'prompt', label: 'Image prompt', kind: 'long', required: true, help: 'The object only: what it is, material, colour, details, 12 to 30 words. No people, place, style, text or "no ..." rules.' },
  { key: 'propStatePrompt', label: 'State prompt', kind: 'long', help: 'When the object changes state: "silent: ...; ringing: ...".' },
  { key: 'brandingColorNotes', label: 'Branding colour notes', kind: 'long', help: 'Only for a product.' },
  { key: 'brandingApplicationPrompt', label: 'Branding application', kind: 'long', help: 'Only for a product.' },
  { key: 'leaveOut', label: 'Leave out', kind: 'long', help: 'Optional. What the picture of the object must not contain, as a short phrase ("any text, any hands"). The editor adds it to the prompt as "Do not include: ...".' },
];

export const PRE_PUSH_CHECKLIST = [
  'Every `environment`, `characters[]`, `products[]` and\n      `voiceCharacterName` is the name of a character in the registry above.',
  'Every `sceneSlugline` matches a script heading exactly.',
  '`shot` numbers are sequential and unique across the project.',
  'No enum field holds free text.',
  'No invented preset ids, voice ids or URLs.',
  '`cameraMovementPreset` is never blank; cards are `none` and "locked".',
  'Every speaking character\'s `voiceNotes` starts with Man, Woman, Boy or Girl.',
  'Every card says which side draws its text (`drawn: video` or `drawn: app`).',
  'Bible-level data is not repeated inside shot blocks.',
  'Narration is in `voiceoverText` with `speakerType` set, not only\n      inside `description`.',
  'The script is loaded in the app (the Director tool will not open\n      without one).',
];
