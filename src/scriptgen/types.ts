// What the Script Generator keeps in the app: the content that used to live as markdown files in the generator folder
// (niches, structures, visual styles, extras), plus the frame rules and the list of style variations they share.
// Plain types and constants only, so the tests run under node's test runner.

/** Where an item came from. An imported item that the user then edits becomes `edited`, and a later import leaves it alone. */
export type Origin = 'import' | 'user';

export type Stamped = {
  /** Short, stable name used in the brief and in links between items (a file name without .md for imported items). */
  id: string;
  name: string;
  origin: Origin;
  /** True once the user has changed an imported item in the app. */
  edited: boolean;
  /** The file the item was imported from, for the record. */
  sourceName?: string;
  createdAt: string;
  updatedAt: string;
};

// ---- niches ----------------------------------------------------------------------------------------------------------

export type NicheSectionKey =
  | 'useWhen' | 'must' | 'never' | 'research' | 'bible' | 'scriptAndShots' | 'disclaimers' | 'stopAndAsk' | 'checklist';

export type NicheSectionInfo = {
  key: NicheSectionKey;
  /** The heading used in the old markdown file. */
  heading: string;
  label: string;
  help: string;
};

export const NICHE_SECTIONS: NicheSectionInfo[] = [
  { key: 'useWhen', heading: 'Use this file when', label: 'Use this when', help: 'What kind of topic belongs to this niche.' },
  { key: 'must', heading: 'Must', label: 'Must', help: 'Rules the content always follows. One rule per line.' },
  { key: 'never', heading: 'Never', label: 'Never', help: 'Things the content never does or shows. One rule per line.' },
  { key: 'research', heading: 'Research', label: 'Research rules', help: 'Which sources come first, and what must be sourced more strictly.' },
  { key: 'bible', heading: 'Bible', label: 'Bible rules', help: 'What each bible section must contain for this niche.' },
  { key: 'scriptAndShots', heading: 'Script and shots', label: 'Script and shots', help: 'Tone, language, framing and camera rules.' },
  { key: 'disclaimers', heading: 'Disclaimers', label: 'Disclaimers', help: 'Lines the film must close with, when they apply.' },
  { key: 'stopAndAsk', heading: 'Stop and ask the user first', label: 'Stop and ask first', help: 'Cases where the generator must ask before going on.' },
  { key: 'checklist', heading: 'Checklist before finishing', label: 'Checklist before finishing', help: 'What is checked before a run is handed over.' },
];

export type Niche = Stamped & {
  /** The id of the structure this niche uses unless the brief names another. Set here, nowhere else. */
  defaultStructureId: string;
  /** Each section is a list of lines (rules). `useWhen` is normally one line. */
  sections: Record<NicheSectionKey, string[]>;
};

// ---- structures ------------------------------------------------------------------------------------------------------

export type CardKind = 'none' | 'title' | 'banner' | 'end';
export const CARD_KINDS: CardKind[] = ['none', 'title', 'banner', 'end'];

export type Beat = {
  name: string;
  /** Share of the running time, in percent, as a range (cards included). */
  shareMin: number;
  shareMax: number;
  /** `1` is exactly one chapter; `1+` is one or more. A structure has at most one `1+` beat. */
  chapters: '1' | '1+';
  card: CardKind;
  mustDo: string;
};

export type Structure = Stamped & {
  description: string;
  beats: Beat[];
  /** Niche ids this structure is also suggested for (the default link is set on the niche, not here). */
  alsoSuggestedFor: string[];
};

export type FrameRule = { card: CardKind; added: string; where: string };

/** One set of card rules for every structure. The four card kinds are fixed (the importer and checker depend on them). */
export type FrameRules = {
  rules: FrameRule[];
  /** Films this long (in seconds) or longer get the frame. */
  minSeconds: number;
  /** How many shots one card takes. */
  shotsPerCard: number;
};

export const DEFAULT_FRAME_RULES: FrameRules = {
  rules: [
    { card: 'none', added: 'Nothing', where: '' },
    { card: 'title', added: "Title card showing the film's title", where: "First shot of that beat's chapter, straight after the hook" },
    { card: 'banner', added: "Chapter banner showing the chapter's title", where: 'First shot of each chapter in that beat' },
    { card: 'end', added: 'End card with no text, calm, with clear space', where: 'Last shot of the film' },
  ],
  minSeconds: 90,
  shotsPerCard: 1,
};

// ---- visual styles ---------------------------------------------------------------------------------------------------

/** A named variation (Dawn Pastel, Golden Dusk ...). Each base style offers some of them. */
export type StyleVariation = {
  id: string;
  name: string;
  /** What it changes, in a few words ("Colours and light"). */
  changes: string;
  /** Words added to the base style's look line. */
  words: string;
};

export type VisualStyle = Stamped & {
  /** The group tab ("Indian traditional"). */
  group: string;
  /** One line about the style. */
  summary: string;
  /** The look line that goes into the brief, the bible and every shot prompt. */
  line: string;
  /** Things this look keeps out of the picture (comma separated), if any. */
  avoid: string;
  /** Rows of the style's notes table (Colours, Light, Characters ...). */
  details: Record<string, string>;
  suitsNiches: string[];
  watchOut: string;
  /** Ids of the variations this style offers. */
  variationIds: string[];
  /** The full look line of each variation this style offers (variation id to line), as the style file wrote it. */
  variationLines?: Record<string, string>;
  /** A small sample picture of the style (a data URL, long side at most 640 px), if one was added. */
  samplePicture?: string;
  /** Sample pictures of the style's variations (variation id to data URL). */
  variationPictures?: Record<string, string>;
};

// ---- extras ----------------------------------------------------------------------------------------------------------

/**
 * The numbers the YouTube check reads (mockup 10e: "limits as numbers", used at once). The defaults are the ones the generator's
 * check_project.py hard-codes, so a Library that never touched them gives the same errors and warnings as the Python checker.
 */
export type YoutubeLimits = {
  /** A title longer than this is an error. */
  titleMax: number;
  /** A title longer than this (and not over the maximum) is a warning: it is usually cut off. */
  titleWarn: number;
  /** The description, in characters (an error) and in bytes (a warning, because the API counts bytes). */
  descriptionMax: number;
  /** The tags together, in characters (a tag with a space counts two more, the commas one each). */
  tagsMax: number;
  /** The number of tags aimed for (a warning outside it). */
  tagsAimMin: number;
  tagsAimMax: number;
  /** More hashtags than this is a warning ... */
  hashtagsWarnOver: number;
  /** ... and more than this is an error: YouTube ignores all of them. */
  hashtagsIgnoredOver: number;
  /** YouTube shows chapters only from this many lines on. */
  chaptersMin: number;
  /** Each chapter lasts at least this many seconds. */
  chapterMinSeconds: number;
};

export const DEFAULT_YOUTUBE_LIMITS: YoutubeLimits = {
  titleMax: 100, titleWarn: 70, descriptionMax: 5000, tagsMax: 500, tagsAimMin: 10, tagsAimMax: 15,
  hashtagsWarnOver: 5, hashtagsIgnoredOver: 60, chaptersMin: 3, chapterMinSeconds: 10,
};

export type ExtraLimit = { item: string; limit: string; source: string };
/** How the step 6 form asks for a section of an extra (mockup 10e, the builder). */
export type ExtraKind = 'text' | 'list' | 'options' | 'choice' | 'chapters';

/** The checks a section can have, from a fixed menu. The platform limits (numbers) and the built-in checks of the YouTube extra are code in the app. */
export type ExtraCheck = 'length' | 'leftover' | 'times' | 'links';

/**
 * One section of an extra. A section from the old folder has a name and rules only (no kind): it is a description for the model and
 * the reader, not a place in the form. A section with a kind is a place in the step 6 form, with its limit and its checks.
 */
export type ExtraSection = {
  name: string;
  rules: string;
  /** text: one block. list: one item per line. options: several to choose from, one picked. choice: one answer from a short list. chapters: the chapter lines, worked out from the shots. */
  kind?: ExtraKind;
  /** text: most characters. list and options: most characters of one item. */
  max?: number;
  /** list: most lines. options: how many options to write. */
  count?: number;
  /** choice: the answers (yes and no when empty). */
  choices?: string[];
  /** The checks that apply (the menu above). */
  checks?: ExtraCheck[];
  /** True when the form may leave it empty. */
  optional?: boolean;
};

/**
 * An extra (YouTube metadata first). Phase 1 keeps what the generator wrote about it: the platform limits, the rules for
 * each part, the form the AI fills and what the checker tests. The builder that turns these into editable sections and
 * checks comes with the extras step.
 */
export type ExtraDefinition = Stamped & {
  purpose: string;
  /** Date the limits were last checked, as YYYY-MM-DD, or empty. */
  checkedOn: string;
  limits: ExtraLimit[];
  /** The numbers the check reads (YouTube only so far). A missing or unreadable number means the default above. Older saves have none. */
  limitNumbers?: Partial<YoutubeLimits>;
  sections: ExtraSection[];
  form: string;
  checkNotes: string;
};

// ---- runs --------------------------------------------------------------------------------------------------------------

/** The Library items a run started from, kept as they were so that editing the Library later never changes a run. */
export type RunSnapshots = {
  niche: Niche | null;
  structure: Structure | null;
  style: VisualStyle | null;
  frameRules: FrameRules;
  takenAt: string;
};

/** A source of the research. A source with a link starts unchecked: you open it and tick it before a fact may rest on it. */
export type ResearchSource = {
  id: string;
  /** The real link, or empty when the source is known but could not be opened (and for the story's own canon, S0). */
  url: string;
  title: string;
  /** primary, reference, journalism, official or original. */
  type: string;
  why: string;
  tags: string;
  /** True once you have opened the link and seen that it says what is claimed. */
  checked: boolean;
  /**
   * A source with no link that is cited by edition and page, such as a book or a manuscript (C-016, APP-535). With both parts filled in the source
   * is accepted without a link: Run all does not wait on it. It is not written into the bible's source table, which lists links only.
   */
  citation?: { edition: string; page: string };
};

export type ResearchFact = {
  id: string;
  fact: string;
  /** Ids of the sources it rests on (S1, S2 ...). */
  sources: string[];
  /** high, medium, or canon for a fact the story itself invents. */
  confidence: string;
  notes: string;
};

export type ResearchTerm = { term: string; meaning: string; note: string; source: string };
export type ResearchShowItem = { what: string; kind: 'character' | 'environment' | 'prop'; why: string; facts: string[] };

/** Step 2 of a run: what the script may state as fact, each tied to a source. Written as 2_Research.md. */
export type Research = {
  question: string;
  sources: ResearchSource[];
  facts: ResearchFact[];
  disputed: string[];
  doNotClaim: string[];
  terms: ResearchTerm[];
  show: ResearchShowItem[];
  openItems: string[];
  /** Notes brought from the open project's Research page (APP-250): leads for the research draft, never facts and never written into 2_Research.md. */
  notes?: string[];
};

/** A place the shots use ("ENV-SQUARE-DAWN"): one row of the production-level table of bible section 6. */
export type BibleEnvironment = { id: string; name: string; description: string; prompt: string; timeOfDay: string; /** Named areas of the place that shots can use, separated by semicolons (APP-272). */ coverageZones?: string };

/** A character, deity or voice. `fields` holds the 24 fields of a character block of bible section 7 (id included), as text. */
export type BibleCharacter = { id: string; fields: Record<string, string> };

export type BibleProp = {
  id: string;
  /** prop or product. */
  type: string;
  name: string;
  description: string;
  prompt: string;
  propStatePrompt: string;
  brandingColorNotes: string;
  brandingApplicationPrompt: string;
  /** What the picture must not contain (APP-272). */
  leaveOut?: string;
};

export type BibleGlossaryEntry = { term: string; meaning: string; /** The lore details of the World page (APP-273); all optional. */ category?: string; details?: string; visualCue?: string; usage?: string };

/** One row of a World list: the keys are those of the field definitions in bibleFields.ts. */
export type WorldRow = Record<string, string>;

/** Step 3 of a run: the production bible, written as 3_Production_Bible.md in the app's own sections. */
export type Bible = {
  /** Section 3: title, logline, directorPersona, directorPersonaPrompt, selectedStyle, productionFormat. */
  basics: Record<string, string>;
  /** The moodboard fields of section 3 (UI only). */
  moodboard: Record<string, string>;
  /** Section 4. */
  universe: Record<string, string>;
  glossary: BibleGlossaryEntry[];
  /** Sections 5, 6 and 9, the World lists (APP-273): map regions, factions, places of the world, looks of the world. Optional: runs saved before it have none. */
  world?: Partial<Record<'regions' | 'factions' | 'spots' | 'looks' | 'personas' | 'stacks', WorldRow[]>>;
  /** Section 5: why a map and factions are not needed ("N/A" text) or a note, and the one-line factions summary. */
  mapNote: string;
  factionsSummary: string;
  /** Section 6, production level. */
  places: BibleEnvironment[];
  /** Section 7. */
  characters: BibleCharacter[];
  /**
   * The model was asked for the characters and wrote none besides the narrator, which is right for a film the narrator tells alone, for example an
   * explainer about an object (APP-289). Run all then treats the characters section as done instead of asking again. Optional: older runs have none.
   */
  charactersNone?: boolean;
  /** Section 8. */
  props: BibleProp[];
  /** Section 9. */
  look: Record<string, string>;
  /** Section 10: the seven Creative DNA values and `notes`. */
  dna: Record<string, string>;
};

/** A chapter of the film: one beat of the structure, or one of several when the structure lets a beat grow. */
export type ScriptChapter = {
  /** About the content, not the beat's name ("The Rope, the Nest and the Wait"). */
  title: string;
  /** The structure beat this chapter belongs to (empty when the run has no structure). */
  beat: string;
  summary: string;
  /** One short sentence for the spoken chapter banner (when the cards are spoken). */
  preview: string;
};

export type ScriptLine = { speaker: string; text: string };

/** One scene of 4_Script.txt. A scene is one narrated shot unless it needs more (two speakers, one action in two framings). */
export type ScriptScene = {
  /** Index into `chapters`. */
  chapter: number;
  /** INT. / EXT. / INT./EXT. / I/E., then LOCATION - TIME, 90 characters at most. */
  slugline: string;
  action: string;
  /** The ENV- code of the place (a place in the bible). */
  environment: string;
  /** Codes of the characters and props in frame. */
  characters: string[];
  /** The ids of the research facts the narration rests on (F1, C2 ...). */
  facts: string[];
  /** How many narrated shots this scene takes (1 to 3). */
  shots: number;
  lines: ScriptLine[];
};

/** Step 4, first part: the chapter plan and the script, written as 4_Script.txt. */
export type Script = {
  chapters: ScriptChapter[];
  /** One short sentence that follows the title on a spoken title card. */
  titlePreview: string;
  /** How many chapters the structure's growing (1+) beat has. */
  growingChapters: number;
  scenes: ScriptScene[];
  approved: boolean;
};

/** What is written for one shot (a narrated one; the cards are made from the script). The key is `<scene index>.<n>` for the n-th narrated shot of a scene. */
export type ShotDraft = {
  /** The ACTION line of the description: what is seen. */
  action: string;
  /** The picture prompt, 40 words at most, with the locked description of every character in frame. */
  prompt: string;
  keyMessage: string;
  /** Plain words about the angle ("wide, eye level"). */
  cameraAngle: string;
  /** Preset ids of the app (see the Presets page). Empty = no hint. */
  shotType: string;
  lighting: string;
  camera: string;
  lens: string;
  yaw: number;
  pitch: number;
  motionPrompt: string;
  /** One of the movement preset ids; `none` for none. */
  movement: string;
  /** The music cue; it is written on the first shot of the scene. */
  music: string;
  sfx: string;
  /** A TransitionType name (CROSS_FADE ...), or empty. */
  transition: string;
  /** Extra source lines (url | title | tags) or the line No factual claim. */
  sources: string;
  /** Optional (APP-239): this shot's film look, off or strength 90 with a reason after a bar (off | flashback); empty follows the project film look. Written as filmLookOverride only when filled. */
  filmLookOverride?: string;
  // Slice 1 of plan 48 (APP-268). Drafts saved before it have none of these, so every reader treats a missing one as empty.
  /** A second movement that follows `movement` ("then ..."): a movement preset id, or empty. */
  movement2?: string;
  /** Camera feel ids of the app (src/data/cameraFeel.ts); empty = Auto. */
  focus?: string;
  stability?: string;
  pace?: string;
  /** Continuity context of the shot: empty = Auto, `on` = Force On, `off` = Force Off. */
  continuity?: '' | 'on' | 'off';
  /** A director persona id of the app, or empty = the project's. */
  persona?: string;
  /** Creative DNA values for this shot only, as `field: value` pairs separated by commas, or empty. */
  dna?: string;
  /** Short phrases, comma separated, that the picture must show; or empty. */
  triggers?: string;
  /** Who speaks this shot's line: `auto`, `model`, `provider` or `none`; empty = follow the project. */
  voiceSource?: '' | 'auto' | 'model' | 'provider' | 'none';
  /** The length of the transition into the next shot, in seconds (a number as text); empty = 1. */
  transitionSeconds?: string;
  /** Who wears which outfit in this shot, by name: `Meera = Festival wrap; Nora = Rooftop jacket`. Empty = everyone in their base look. */
  outfits?: string;
  // APP-248, chosen on the shot card. Drafts saved before it have none of these; empty follows the scene and the script.
  /** Who is in frame in this shot: bible codes separated by commas (`CH-PIP, PROP-KITE`), `none` for nobody, empty = the scene's characters and props. */
  cast?: string;
  /** Whose voice says this shot's line: a bible character code (`CH-NARRATOR`), or empty = the speaker of the line in the script. */
  voice?: string;
  /** What the picture of this shot must not show, written as things (`text, a logo`). The app adds it to the picture prompt as "Do not include: ...". Written as leaveOut only when filled. */
  leaveOut?: string;
  // Plan 48 slice 3 (APP-322): how the frame is built and how the sound is handled. Drafts saved before it have none; empty = not set.
  /** Library ids of the app (data/compositionData, weatherData, eyelineData): the frame, the weather, where the subject looks, which side of the frame. */
  composition?: string;
  weather?: string;
  eyeline?: string;
  screenSide?: string;
  /** Numbers as text: focal length in mm (8 to 800), aperture as an f-stop (0.95 to 32), focus distance in metres (0.1 to 1000). */
  focalLength?: string;
  aperture?: string;
  focusDistance?: string;
  /** What sound the shot may have: automatic, narration-only, ambience-only, dialogue-only, no-music, silent or model-audio (services/audioPolicy); empty = follow the scene and the project. */
  audioPolicy?: string;
  /** The size this shot is filmed at (480p, 720p, 1080p, 1440p or 2160p); empty = the project's, then the engine's own. */
  videoResolution?: string;
  /** Seconds this shot is filmed for, as text (1 to 60); empty = the Filming step's Seconds setting. The editor snaps it to a length the video model offers (APP-933, GEN-050). */
  clipSeconds?: string;
};

/** Step 4, second part: the shots, written as 5_Shots.md. The shot list itself comes from the script; this keeps what is written for each shot. */
export type Shots = {
  drafts: Record<string, ShotDraft>;
  /** Who draws the words of a title card or chapter banner: the video model (`video`) or the app (`app`). */
  cardDrawn: 'video' | 'app';
  /** The shot (its number in the film) whose picture the thumbnail row of the bible names; 0 = the first narrated shot with a character. */
  thumbnailShot: number;
};

/** The YouTube metadata extra: everything for the upload page. The chapters and the links are made from the script, the shots and the bible. */
export type YoutubeExtra = {
  /** Exactly three. */
  titles: string[];
  /** 1 to 3. */
  recommended: number;
  reason: string;
  /** Two lines that say what the viewer will learn (they show before "more"). */
  intro: string;
  covers: string[];
  /** A caution the script itself gives, in the script's words, or empty. */
  caution: string;
  /** One line that says the visuals were made with AI. */
  aiLine: string;
  /** Written with the #, no spaces. */
  hashtags: string[];
  tags: string[];
  /** The shot number the thumbnail is based on. */
  thumbnailShot: number;
  thumbnailRefs: string[];
  thumbnailText: string;
  thumbnailPrompt: string;
  pinnedComment: string;
  videoLanguage: string;
  category: string;
  madeForKids: 'yes' | 'no';
  madeForKidsReason: string;
  aiDisclosure: 'required' | 'not required' | 'decide at upload';
  aiDisclosureReason: string;
  byHand: string[];
};

/** What was written for one extra made from the builder: each section's lines by the section's name, and the option picked (1 to N) where a section offers options. */
export type CustomExtra = { values: Record<string, string[]>; picks: Record<string, number> };

/** Step 6 of a run, the extras: the YouTube extra (built in) and the extras made from the Library's builder, by their id. */
export type Extras = { youtube: YoutubeExtra | null; custom?: Record<string, CustomExtra> };

/** One generator job: a brief and, in later releases, the research, bible, script and shots made from it. */
/** How one film uses the niche's rules (the Rules card on the first wizard page). `off` holds the exact text of the rules that are turned off, `added` the rules written for this film only. */
export type RunRules = {
  /** niche: the niche's rules as they are (default). choose: the niche's rules minus `off` plus `added`. none: no niche rules. */
  mode: 'niche' | 'choose' | 'none';
  off: Partial<Record<NicheSectionKey, string[]>>;
  added: Partial<Record<NicheSectionKey, string[]>>;
};

export type Run = Stamped & {
  /** The folder of this film (inside the master folder), made when its first step is approved. Empty on the web build and for runs made before it. */
  folder?: string;
  /** The rules of this film (Rules card). Runs made before it have none, which means the niche's own rules. */
  rules?: RunRules;
  /** How much research this film needs: full (step 2 as written), light (the same step, but a link need not be opened and ticked) or none (the app writes a short research file for an invented story and approves step 2). Empty: the niche's default. */
  researchMode?: 'full' | 'light' | 'none';
  /** The topic type it was started from on the Topics page ("Animal Stories"). Empty for a run started on the Runs page. */
  topicType?: string;
  /** The exact topic sentence it was started from on the Topics page, so the page can tell the topic has a film. */
  topicText?: string;
  /** The channel it was started for (Topics page), with what the later steps need from it. A film without a channel has none. */
  channel?: RunChannel;
  /** Set when the run was started from a written description (New run, Describe your film): the words, what was understood from them, what came from the niche's default setup and what could not be used. The wizard shows it on the brief. */
  fromDescription?: { text: string; understood: string[]; fromDefault: string[]; ignored: string[] };
  topic: string;
  /** The brief, one text value per key (the keys of 1_Brief.md). */
  brief: Record<string, string>;
  /** Brief keys the app filled with a default; they are written with "(default)" in the brief text. */
  defaulted: string[];
  approvalMode: 'step-by-step' | 'run-all';
  /** Steps the user has approved (1 is the brief). */
  approved: number[];
  /** The step the wizard opens on. */
  step: number;
  styleId: string;
  variationId: string;
  snapshots: RunSnapshots;
  /** True once the brief is approved: the snapshots stop following the Library. */
  frozen: boolean;
  /** Step 2. Runs made before step 2 existed have none. */
  research?: Research | null;
  /** Step 3. Runs made before step 3 existed have none. */
  bible?: Bible | null;
  /** Step 4, first part. Runs made before it existed have none. */
  script?: Script | null;
  /** Step 4, second part. */
  shots?: Shots | null;
  /** Step 6. */
  extras?: Extras | null;
  /** Step 7: when the package was written into a project, which project, and how much it was. */
  projectImport?: ProjectImport | null;
};

/** What a film keeps of its channel: the music its cues start from and the YouTube audience setting. Its voice and character pictures are read from the channel when the film is imported. */
export type RunChannel = { id: string; name: string; music?: string; madeForKids?: boolean };

export type ProjectImport = { at: string; projectName: string; shots: number; scenes: number; references: number; scriptWords: number };

// ---- settings and the import record -----------------------------------------------------------------------------------

export type ImportCounts = { niches: number; structures: number; styles: number; variations: number; extras: number };

export type ImportRecord = {
  at: string;
  folder: string;
  counts: ImportCounts;
  skipped: string[];
  warnings: string[];
};

/** A music style: words that go into a shot's music cue (Library > Music styles). The generator folder has no list, so this is made in the app. */
export type MusicStyle = Stamped & {
  /** The group ("Indian traditional"). */
  group: string;
  /** The text written into the music cue when the style is chosen. */
  words: string;
  /** Mood tags ("calm", "warm"). */
  moods: string[];
  /** Niche ids this style is suggested for. */
  suitsNiches: string[];
};

export type ScriptGenSettings = {
  /** An id a shot holds that the app does not have (golden_hour) to the real app preset id that stands in for it. */
  presetAliases: Record<string, string>;
  /** True once the starter music styles were written, so deleting them all later is not undone. */
  musicSeeded: boolean;
  frameRules: FrameRules;
  variations: StyleVariation[];
  imports: ImportRecord[];
  /** Save a copy of the run, named "X backup", before "Redo all with AI" replaces the brief. */
  backupBeforeRedo: boolean;
  /** Who answers the AI steps: the app's own text model, or an agent connected over MCP (it uses the script_generator_* tools). Older saves have none, which means 'app'. */
  aiRoute: 'app' | 'mcp';
  /** True once the written look lines (the 900 variation lines) were added to the styles of a Library that was seeded before it had them (APP-243). Older saves have none. */
  variationLinesFilled?: boolean;
  /** True once the cinematic-genre niches and structures (horror, thriller ... anime, C-035) were added to a Library that was seeded before them. Older saves have none. */
  cinematicGenresAdded?: boolean;
  /** The master folder: every film gets its own folder inside it (script files, and the editor project after the import). Asked once, desktop only. */
  masterFolder?: string;
  /** The Topics page: the types and topics of every niche. Older saves have none, which means the built-in list. */
  topicTypes?: Array<{ id: string; niche: string; name: string; topics: string[]; details?: Record<string, Record<string, unknown>> }>;
  /** The Topics page: the default setup of each niche (by niche id), changed on the page. Older saves have none. */
  nicheSetups?: Record<string, Record<string, string>>;
  /** The channel presets of the Topics page (channels.ts). Older saves have none. */
  channels?: import('./channels.ts').Channel[];
  /** The Topics page asks the model for more topics by itself when a type has fewer than three unused ones. Older saves have none, which means on. */
  topicAutoRefill?: boolean;
  /** Which built-in topic list the saved topicTypes already include (see TOPIC_SEED_VERSION in topics.ts). */
  topicSeedVersion?: number;
  /** True once the ready-made social extras (TikTok, Instagram Reels ... Telegram) were added to a Library that was made before them, so deleting one later is not undone. Older saves have none. */
  socialExtrasAdded?: boolean;
  /** The Script Format kit folder the app writes (Library, Generator kit). Empty until you choose one. */
  kitFolder?: string;
  /** What the app wrote into the kit folder last time: the app version, the kit fingerprint, when, and a checksum for each file, so it can tell what you edited and when the kit is out of date. */
  kitWritten?: { appVersion: string; hash: string; at: string; files: Record<string, string> };
  /** Write the kit again by itself when the app or the Library changed (needs the desktop app and a kit folder). Older saves have none, which means on. */
  kitAutoWrite?: boolean;
};

export const EMPTY_SETTINGS = (): ScriptGenSettings => ({ presetAliases: {}, musicSeeded: false, frameRules: DEFAULT_FRAME_RULES, variations: [], imports: [], backupBeforeRedo: true, aiRoute: 'app' });

/** A short, filename-safe id made from a name ("Soft flute" gives "soft-flute"). */
export const slugify = (name: string): string =>
  name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
