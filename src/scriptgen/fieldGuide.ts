// The field guide: every saved field of Project work, and what the Script Generator does with it (APP-269, plan 48).
//
// Each table below has one entry for every key of an app type. The type of the table is `Record<keyof AppType, Entry>`, so the build
// (`npx tsc -p tsconfig.build.json --noEmit`) fails when someone adds a field to the app type without deciding here what the generator does
// with it, and also when a field is removed or renamed. The decision is one of:
//   written   the generator writes it into the package and the importer reads it back (the test checks the shot fields).
//   planned   the generator does not write it yet; the tracker item says when it will.
//   skipped   the generator never writes it, for a reason that is not a gap (see `Why`).
// Plain data only; nothing in the app reads this file, so it costs nothing at run time.
//
// Not covered here, on purpose (decided 2026-12-14, plan 98 / APP-822 and APP-823): the cost bookkeeping. `UsageLedger.estimates` (a guess made
// before a batch) and `CostSettings.budgetTargets` (per-category budget targets) belong to the project but are not Project work a script
// describes: the Script Generator never writes them and never reads them back. A script's package has no price and no budget. Skipped, with
// that reason; the field guide types only cover ShotPrompt, ReferenceItem, StoryBible and the world types, so no table entry is needed.

import type {
  CharacterAgeVariant, CharacterOutfit, OutfitGarmentPiece, ReferenceItem, ShotPrompt, StoryBible, WorldbuildingCustomLook, WorldbuildingEnvironment,
  WorldbuildingFaction, WorldbuildingGlossaryEntry, WorldbuildingMapRegion, WorldbuildingState,
} from '../types.ts';

export type Why =
  /** A picture, a clip or a sound file (or the list of its versions): the editor makes it. */
  | 'media'
  /** A state or a result the editor writes while it works (generating, checks, reviews, history). */
  | 'runtime'
  /** A choice that is made on a screen of the editor, not in the script (model settings, modals, 3D tools). */
  | 'set-in-app'
  /** Kept by the app outside the project file (Brand Kit, model routing). */
  | 'app-level'
  /** An older field that newer fields replace. */
  | 'legacy';

export type Entry =
  | { how: 'written'; where: string; /** The key of the parsed package shot when it differs from the app's key. */ as?: string }
  | { how: 'planned'; item: string }
  | { how: 'skipped'; why: Why };

const W = (where: string, as?: string): Entry => ({ how: 'written', where, as });
const P = (item: string): Entry => ({ how: 'planned', item });
const S = (why: Why): Entry => ({ how: 'skipped', why });

export const SHOT_GUIDE: Record<keyof ShotPrompt, Entry> = {
  // Identity and out-of-date tracking are made by the editor from the shot itself; a script does not carry them.
  shotId: S('runtime'), mediaBaseline: S('runtime'), characterIds: S('runtime'), environmentId: S('runtime'), productIds: S('runtime'),
  shot: W('5_Shots.md'), sceneNumber: W('5_Shots.md'), sceneShotNumber: W('5_Shots.md'), shotLabel: W('5_Shots.md'), sceneSlugline: W('5_Shots.md'),
  prompt: W('5_Shots.md'), description: W('5_Shots.md'), characters: W('5_Shots.md'), environment: W('5_Shots.md'), products: W('5_Shots.md'),
  shotTypePresetId: W('5_Shots.md'), lightingPresetId: W('5_Shots.md'),
  // The frame, the weather, where the subject looks, the numbers of the lens and the audio policy are written in 5_Shots.md as optional lines (APP-322).
  // Where the music comes from decides whether credits are spent after filming, so it is chosen on the Filming page, not in the script (plan 70). The cues themselves (musicCue, sfxCue) are written.
  musicSource: S('set-in-app'),
  filmedNoMusic: S('runtime'),
  audioPolicy: W('5_Shots.md'), eyelinePresetId: W('5_Shots.md'), screenSideId: W('5_Shots.md'), focusDistanceM: W('5_Shots.md'), compositionPresetId: W('5_Shots.md'), weatherPresetId: W('5_Shots.md'), focalLengthMm: W('5_Shots.md'), apertureStop: W('5_Shots.md'), cameraPresetId: W('5_Shots.md'), lensPresetId: W('5_Shots.md'),
  cameraAngle: W('5_Shots.md'), cameraYaw: W('5_Shots.md'), cameraPitch: W('5_Shots.md'),
  visualTriggers: W('5_Shots.md'), leaveOut: W('5_Shots.md'), analysisNotes: S('runtime'),
  motionPrompt: W('5_Shots.md'), cameraMovementPreset: W('5_Shots.md'), cameraMovementPreset2: W('5_Shots.md'),
  focusStyle: W('5_Shots.md'), cameraStability: W('5_Shots.md'), cameraPace: W('5_Shots.md'),
  usePreviousShotContext: W('5_Shots.md "Continuity context"'), previousShotContextReason: S('runtime'),
  // The size a shot is filmed at, written in 5_Shots.md as an optional line and read back by the importer (plan 54, APP-512).
  videoResolution: W('5_Shots.md'),
  directorPersonaOverride: W('5_Shots.md'), creativeDNAOverride: W('5_Shots.md'), filmLookOverride: W('5_Shots.md'),
  voiceoverText: W('5_Shots.md'), voiceCharacterId: W('5_Shots.md', 'voiceCharacterName'), speakerType: W('5_Shots.md'), voiceoverDurationSeconds: W('5_Shots.md'), clipSeconds: W('5_Shots.md'),
  voiceChangerEnabled: W('5_Shots.md'), voiceSource: W('5_Shots.md'), dialogueVoice: S('set-in-app'),
  keyMessage: W('5_Shots.md'), textCardMode: W('5_Shots.md "CARD" line'),
  musicCue: W('5_Shots.md "Sound" lines'), sfxCue: W('5_Shots.md "Sound" lines'), plannedTransition: W('5_Shots.md "transitionOut"'),
  outfitSelections: W('5_Shots.md', 'outfitPickNames'),
  frameChain: S('set-in-app'), chainedFromShotId: S('runtime'), chainedFromTake: S('runtime'), previousStartFrameUrl: S('media'),
  contextReferences: S('set-in-app'), burstFrame: S('set-in-app'), relightSettings: S('set-in-app'), relightModel: S('set-in-app'), angleKeepEverything: S('set-in-app'),
  motionControlMode: S('set-in-app'), motionControlOrientation: S('set-in-app'), motionControlKeepSound: S('set-in-app'), multiFrameShotNumbers: S('set-in-app'),
  imageUrl: S('media'), imageVersions: S('media'), archivedImageVersions: S('media'), selectedVersionIndex: S('media'), startFrameUrl: S('media'), endFrameUrl: S('media'), sketchUrl: S('media'),
  videoUrl: S('media'), videoVersions: S('media'), archivedVideoVersions: S('media'), selectedVideoIndex: S('media'), chainParts: S('media'), motionReferenceUrl: S('media'), openPoseSourceUrl: S('media'),
  openPoseReferenceUrl: S('media'), voiceoverUrl: S('media'), voiceoverVersions: S('media'), archivedVoiceoverVersions: S('media'), selectedVoiceoverIndex: S('media'),
  // Made by lip sync and character swap from a filmed take: a script has no filmed take.
  aiChange: S('runtime'),
  shotManagerNote: S('set-in-app'), shotManagerCaption: S('set-in-app'),
  generatedBy: S('runtime'), isGenerating: S('runtime'), isEditing: S('runtime'), isSketching: S('runtime'), aiFeedback: S('runtime'), cinematographyCritique: S('runtime'),
  isFilming: S('runtime'), isAngleGenerating: S('runtime'), motionPromptIsGenerating: S('runtime'), openPoseIsGenerating: S('runtime'), voiceoverIsGenerating: S('runtime'),
  qa: S('runtime'), cardPlate: S('runtime'), audioRemoved: S('runtime'), continuityRefinedPrompt: S('runtime'), continuityRefinedFor: S('runtime'), continuityRefinementSummary: S('runtime'),
  continuityRefinementPasses: S('runtime'), filmingContinuityRefinedPrompt: S('runtime'), filmingContinuityRefinementSummary: S('runtime'),
  filmingContinuityRefinementPasses: S('runtime'), continuityReview: S('runtime'),
  videoReviews: S('runtime'), videoTakeComparison: S('runtime'),
};

export const REFERENCE_GUIDE: Record<keyof ReferenceItem, Entry> = {
  // Sign-off and priority are decisions made on the picture in the editor, not written in a script.
  approval: S('set-in-app'), priority: S('set-in-app'),
  id: W('3_Production_Bible.md'), type: W('3_Production_Bible.md'), name: W('3_Production_Bible.md'), description: W('3_Production_Bible.md'), prompt: W('3_Production_Bible.md'),
  tags: W('3_Production_Bible.md'), consistencyLocks: W('3_Production_Bible.md'), consistencyNotes: W('3_Production_Bible.md'), consistencyLockStates: W('3_Production_Bible.md'),
  recognitionSignature: W('3_Production_Bible.md'), environmentTimeOfDay: W('3_Production_Bible.md'), propStatePrompt: W('3_Production_Bible.md'),
  brandingColorNotes: W('3_Production_Bible.md'), brandingApplicationPrompt: W('3_Production_Bible.md'), personalityNotes: W('3_Production_Bible.md'),
  voiceNotes: W('3_Production_Bible.md'), speechStyle: W('3_Production_Bible.md'), gestureNotes: W('3_Production_Bible.md'), doDontRules: W('3_Production_Bible.md'),
  backstory: W('3_Production_Bible.md'), characterGoals: W('3_Production_Bible.md'), characterArc: W('3_Production_Bible.md'), relationships: W('3_Production_Bible.md'),
  designNotes: W('3_Production_Bible.md'), baseAge: W('3_Production_Bible.md'),
  outfits: W('3_Production_Bible.md', 'outfitEntries'), ageVariants: W('3_Production_Bible.md', 'ageVariantEntries'),
  characterBackground: W('3_Production_Bible.md', 'background'), baseReferenceMode: W('3_Production_Bible.md'), characterPerspective: W('3_Production_Bible.md', 'perspective'), environmentCoverageZones: W('3_Production_Bible.md'),
  leaveOut: W('3_Production_Bible.md'), useNotesInPrompts: W('3_Production_Bible.md'), scaleReferenceNote: W('3_Production_Bible.md'),
  voiceType: S('set-in-app'), voiceOnly: S('set-in-app'), voiceProfile: S('set-in-app'), elevenLabsVoiceId: S('set-in-app'), elevenLabsModelId: S('set-in-app'),
  elevenLabsOutputFormat: S('set-in-app'), anglePresetIds: S('set-in-app'), customAnglePresets: S('set-in-app'), cameraYaw: S('set-in-app'), cameraPitch: S('set-in-app'),
  worldProvider: S('set-in-app'), worldModelId: S('set-in-app'), worldId: S('set-in-app'), blockoutEngine: S('set-in-app'), multiAngleMeta: S('set-in-app'),
  imageUrl: S('media'), imageVersions: S('media'), selectedVersionIndex: S('media'), imageVersionNotes: S('media'), multiAngleUrls: S('media'), worldViewUrl: S('media'),
  worldMeshUrl: S('media'), worldPanoramaUrl: S('media'), worldThumbnailUrl: S('media'), blockoutMeshUrl: S('media'), turnaroundUrls: S('media'), expressionSet: S('media'),
  poseSet: S('media'), materialSwatches: S('media'), scaleReferenceUrl: S('media'), swimsuitBaseUrl: S('media'),
  characterSheetUrl: S('media'), characterSheetVersions: S('media'), creature: S('set-in-app'), isGeneratingSheet: S('runtime'), creatureBusyStep: S('runtime'),
  analysisNotes: S('runtime'), generatedBy: S('runtime'), isGenerating: S('runtime'), isGeneratingAngles: S('runtime'), isGeneratingWorld: S('runtime'), worldGeneratedAt: S('runtime'),
  blockoutGeneratedAt: S('runtime'), isGeneratingBlockout: S('runtime'), isGeneratingOutfits: S('runtime'), isGeneratingSwimsuitBase: S('runtime'), changeHistory: S('runtime'),
};

export const STORY_GUIDE: Record<keyof StoryBible, Entry> = {
  title: W('3_Production_Bible.md'), logline: W('3_Production_Bible.md'), script: W('4_Script.txt'), selectedStyle: W('3_Production_Bible.md'),
  productionFormat: W('3_Production_Bible.md'), directorPersona: W('3_Production_Bible.md'), directorPersonaPrompt: W('3_Production_Bible.md'),
  creativeDNA: W('3_Production_Bible.md'), filmLook: W('3_Production_Bible.md'), categorizedMoodboard: W('3_Production_Bible.md'), worldbuilding: W('3_Production_Bible.md'),
  extraAssets: W('3_Production_Bible.md'), researchSources: W('2_Research.md and the bible'), styleReferences: W('3_Production_Bible.md'), styleWeight: W('3_Production_Bible.md'),
  // styleReferences: the bible line is for reference only. The app's style references are pictures, so the importer does not put the text on the project; the owner adds the pictures in the app (GEN-054, decided 2026-12-20: keep it as it is).
  midjourneyParams: W('3_Production_Bible.md'), publishDetails: W('Extras/YouTube_Metadata.md'), extraDocuments: W('Extras/'), publishPlan: S('set-in-app'),
  plotBeats: W('3_Production_Bible.md'), targetAudience: W('1_Brief.md (audience)'), audienceAnalysis: W('3_Production_Bible.md'), projectType: W('3_Production_Bible.md'), projectGroup: W('3_Production_Bible.md'), projectSubgroup: W('3_Production_Bible.md'),
  directorPersonas: W('3_Production_Bible.md section 10'), directorPersonaPresets: W('3_Production_Bible.md section 10'), videoResolution: W('3_Production_Bible.md'), commercialSubject: W('3_Production_Bible.md'),
  customCamera: S('set-in-app'), voiceSource: S('set-in-app'), dialogueVoice: S('set-in-app'), narratorVoice: S('set-in-app'), projectLanguage: W('3_Production_Bible.md'), chainLongShots: W('1_Brief.md (Setup lines)'), wordRulesMode: S('set-in-app'), musicMix: W('1_Brief.md (Setup lines)'), narrationClipSound: S('set-in-app'), frameMode: S('set-in-app'), sceneMap: S('set-in-app'), creativeDNASceneOverrides: S('set-in-app'),
  productionGuidelines: S('set-in-app'), brandKitId: S('app-level'), pipelineTextOverride: S('app-level'), posterUrl: S('media'),
  scriptRevisions: S('runtime'), microdrama: S('set-in-app'), seriesEpisode: S('set-in-app'), voiceChoicePending: S('runtime'), directorStoryboardSnapshots: S('runtime'), researchReports: S('runtime'),
  characters: S('legacy'), moodboard: S('legacy'),
};

export const WORLD_GUIDE: Record<keyof WorldbuildingState, Entry> = {
  universeName: W('3_Production_Bible.md'), genre: W('3_Production_Bible.md'), tone: W('3_Production_Bible.md'), era: W('3_Production_Bible.md'),
  coreConflict: W('3_Production_Bible.md'), magicSystem: W('3_Production_Bible.md'), technologyLevel: W('3_Production_Bible.md'), rules: W('3_Production_Bible.md'),
  history: W('3_Production_Bible.md'), mapLegend: W('3_Production_Bible.md'), factionsSummary: W('3_Production_Bible.md'), lookNotes: W('3_Production_Bible.md'),
  glossary: W('3_Production_Bible.md'),
  subGenre: W('3_Production_Bible.md'), mapRegions: W('3_Production_Bible.md section 5'), factions: W('3_Production_Bible.md section 5'), environments: W('3_Production_Bible.md section 6'),
  lookStyleIds: W('3_Production_Bible.md (labels of the custom looks)'), customLooks: W('3_Production_Bible.md section 9'),
  templateId: S('set-in-app'),
};

const w = (where: string): Entry => W(where);
const bible5 = '3_Production_Bible.md section 5';
export const MAP_REGION_GUIDE: Record<keyof WorldbuildingMapRegion, Entry> = {
  name: w(bible5), kind: w(bible5), summary: w(bible5), climate: w(bible5), terrain: w(bible5), notes: w(bible5),
  id: S('runtime'), x: S('set-in-app'), y: S('set-in-app'), color: S('set-in-app'), factionIds: S('set-in-app'),
};
export const FACTION_GUIDE: Record<keyof WorldbuildingFaction, Entry> = {
  name: w(bible5), archetype: w(bible5), influence: w(bible5), leader: w(bible5), baseRegionId: W(bible5, 'baseRegionId'), agenda: w(bible5), beliefs: w(bible5), allies: w(bible5), rivals: w(bible5), notes: w(bible5),
  id: S('runtime'), color: S('set-in-app'),
};
const bible6 = '3_Production_Bible.md section 6 (world-level table)';
export const WORLD_PLACE_GUIDE: Record<keyof WorldbuildingEnvironment, Entry> = {
  name: w(bible6), containerType: w(bible6), linkedRegionId: w(bible6), biome: w(bible6), mood: w(bible6), purpose: w(bible6), description: w(bible6), hazards: w(bible6), resources: w(bible6), notes: w(bible6),
  id: S('runtime'),
};
export const GLOSSARY_GUIDE: Record<keyof WorldbuildingGlossaryEntry, Entry> = {
  term: W('3_Production_Bible.md section 4'), meaning: W('3_Production_Bible.md section 4'), category: W('3_Production_Bible.md section 4'), details: W('3_Production_Bible.md section 4'),
  visualCue: W('3_Production_Bible.md section 4'), usage: W('3_Production_Bible.md section 4'), id: S('runtime'),
};
export const CUSTOM_LOOK_GUIDE: Record<keyof WorldbuildingCustomLook, Entry> = { label: W('3_Production_Bible.md section 9'), prompt: W('3_Production_Bible.md section 9'), avoid: W('3_Production_Bible.md section 9'), id: S('runtime'), imageUrl: S('media') };

export const OUTFIT_GUIDE: Record<keyof CharacterOutfit, Entry> = {
  name: W('3_Production_Bible.md "outfits"'), prompt: W('3_Production_Bible.md "outfits"'), description: W('3_Production_Bible.md "outfits" (| when: ...)'),
  id: S('runtime'), garmentPieces: S('set-in-app'), clothingReferenceUrls: S('media'), imageUrl: S('media'), multiAngleUrls: S('media'),
  multiAngleMeta: S('media'), cameraYaw: S('set-in-app'), cameraPitch: S('set-in-app'), isGenerating: S('runtime'), isGeneratingAngles: S('runtime'),
};
/** The editor splits an outfit into garment pieces itself when it plans and renders the outfit, so the generator writes the outfit's own prompt only. */
export const GARMENT_GUIDE: Record<keyof OutfitGarmentPiece, Entry> = {
  id: S('set-in-app'), category: S('set-in-app'), name: S('set-in-app'), prompt: S('set-in-app'), referenceUrls: S('media'), selectedReferenceIndex: S('media'),
  imageUrl: S('media'), isGenerating: S('runtime'),
};
export const AGE_VARIANT_GUIDE: Record<keyof CharacterAgeVariant, Entry> = {
  label: W('3_Production_Bible.md "ageVariants"'), age: W('3_Production_Bible.md "ageVariants"'),
  id: S('runtime'), imageUrl: S('media'), imageVersions: S('media'), isGenerating: S('runtime'), generatedBy: S('runtime'),
};

export const FIELD_GUIDES = {
  shot: SHOT_GUIDE, reference: REFERENCE_GUIDE, storyBible: STORY_GUIDE, world: WORLD_GUIDE, mapRegion: MAP_REGION_GUIDE, faction: FACTION_GUIDE,
  worldPlace: WORLD_PLACE_GUIDE, glossary: GLOSSARY_GUIDE, customLook: CUSTOM_LOOK_GUIDE, outfit: OUTFIT_GUIDE, garment: GARMENT_GUIDE, ageVariant: AGE_VARIANT_GUIDE,
} as const;

/** Every field the generator does not write yet, with the tracker item that will: the honest to-do list of plan 48. */
export const plannedFields = (): Array<{ table: string; field: string; item: string }> => {
  const out: Array<{ table: string; field: string; item: string }> = [];
  for (const [table, guide] of Object.entries(FIELD_GUIDES)) for (const [field, entry] of Object.entries(guide as Record<string, Entry>)) if (entry.how === 'planned') out.push({ table, field, item: entry.item });
  return out;
};
