import test from 'node:test';
import assert from 'node:assert/strict';
import { applyProjectPackage, classifyPackageFile, parseProjectPackage, readKeyValues, readTables, summarizeProjectPackage, withoutPlannedStatus } from './projectPackage.ts';
import type { ProjectPackageState } from './projectPackage.ts';

const BIBLE = `# Production Bible — The Eleventh Day

## 3. Project basics

\`\`\`
title: The Eleventh Day
logline: Why a household sets the rice aside.
directorPersona: None
selectedStyle: Classical Indian miniature painting, gold linework
productionFormat: explainer
\`\`\`

## 4. Universe

\`\`\`
universeName: The Eleventh Day
tone: reverent
magicSystem:
lookNotes: Never shown: gore.
\`\`\`

Glossary:

| \`term\` | \`meaning\` |
|---|---|
| tithi | Lunar day |

## 6. Places / Environments

| \`id\` (ENV-…) | \`name\` | \`description\` | \`prompt\` | \`environmentTimeOfDay\` |
|---|---|---|---|---|
| ENV-KITCHEN | Family Kitchen | A modest kitchen | modest kitchen, morning light | day |

## 7. Characters

\`\`\`
id: CH-NARRATOR
name: Narrator
description: Unseen narrator.
prompt: no visual; voice only
voiceNotes: Warm voice.
tags: narrator, voice
\`\`\`

\`\`\`
id: CH-DADI
name: Dadi
description: A grandmother of about seventy.
prompt: Indian grandmother, cream sari
consistencyLocks: cream sari; silver bun
baseReferenceMode: outfit
baseAge: 70
characterPerspective: full_body
characterBackground: natural
tags: family
elevenLabsVoiceId:
\`\`\`

## 8. Props & Products

| \`id\` (PROP-…) | type (prop/product) | \`name\` | \`description\` | \`prompt\` | \`propStatePrompt\` |
|---|---|---|---|---|---|
| PROP-BOWL | prop | Bowl of Rice | A brass bowl | brass bowl of rice | Shot 2: empty |

## 10. Director / Creative DNA

\`\`\`
directorMode: prestige
lightingIntent: golden
notes: Unhurried.
\`\`\`

## 13. Chapters / Batches

| \`name\` ("Chapter N: Title") | \`sceneRange\` start–end |
|---|---|
| Chapter 1: The Question | 1–2 |

## 14. Research sources

| \`url\` | \`title\` | \`tags\` |
|---|---|---|
| https://example.org/a | Source A | calendar, definition |

## 15. Marketing / extra deliverables

| \`category\` | \`name\` | \`linkedConceptIds\` | \`linkedShotNumbers\` | \`aspectRatio\` |
|---|---|---|---|---|
| thumbnail | Dadi at the lamp | CH-DADI | 2 | 16:9 |
`;

const SHOTS = `# Shots — The Eleventh Day

2 shots in 2 scenes.

\`\`\`
### Shot S01-01 — Scene 1

shot: 1
sceneNumber: 1
sceneShotNumber: 1
shotLabel: S01-01
sceneSlugline: INT. KITCHEN - MORNING
environment: ENV-KITCHEN
characters: CH-DADI
products: PROP-BOWL

# Storyboard
prompt: medium shot, grandmother setting aside a bowl of rice
description: |
  001 / S01-01 | 8s | medium
  ACTION: Dadi moves the bowl.
  AUDIO: Narrator in Hindi.
cameraAngle: Medium, eye level
shotTypePresetId:
cameraYaw / cameraPitch: 0 / 5
creativeDNAOverride: emotionalVector: tender, cameraBehavior: locked

# Filming
motionPrompt: Move in slowly.
cameraMovementPreset: Dolly In
voiceoverText: आज दादी ने चावल नहीं बनाए।
voiceCharacterName: Narrator
speakerType: narrator
voiceoverDurationSeconds: 5.5
voiceChangerEnabled: false

# 14. Sources cited by this shot
https://example.org/b | Source B | story
\`\`\`

\`\`\`
### Shot S02-01 — Scene 2

shot: 2
sceneNumber: 2
environment: ENV-MISSING
characters:
prompt: the lamp flame
\`\`\`
`;

const SCRIPT = `INT. KITCHEN - MORNING
Dadi moves the bowl.

INT. KITCHEN - MORNING
The lamp flame.
`;

const emptyState = (): ProjectPackageState => ({
  storyBible: { title: '', script: '' } as ProjectPackageState['storyBible'],
  references: [],
  shotPrompts: [],
  sceneWall: null,
});

const FILES = [
  { name: '3_Production_Bible.md', text: BIBLE },
  { name: '4_Script.txt', text: SCRIPT },
  { name: '5_Shots.md', text: SHOTS },
  { name: '1_Brief.md', text: '# Brief — X\n\naudience: Hindi-speaking viewers\naspectRatio: 16:9\n' },
];

test('readKeyValues reads block values, empty values and combined keys', () => {
  const fields = readKeyValues(['a: one', 'b:', 'c: |', '  line 1', '  KEY: inside', 'x / y: 1 / 2', 'https://example.org | t']);
  assert.equal(fields.a, 'one');
  assert.equal(fields.b, '');
  assert.equal(fields.c, 'line 1\nKEY: inside');
  assert.equal(fields.x, '1');
  assert.equal(fields.y, '2');
  assert.equal('https' in fields, false);
});

test('a plain value carries on over indented lines, but lists and nested keys are not folded in', () => {
  const fields = readKeyValues([
    'logline: Most people think Ayurveda is a shelf of herbal remedies. It is',
    '  really a complete system of doshas, agni, and daily and seasonal',
    '  routine, built from three classical texts.',
    'director: None',
    'characters: A',
    '  - B',
    'next: x',
  ]);
  assert.equal(fields.logline, 'Most people think Ayurveda is a shelf of herbal remedies. It is really a complete system of doshas, agni, and daily and seasonal routine, built from three classical texts.');
  assert.equal(fields.director, 'None');
  assert.equal(fields.characters, 'A');
  assert.equal(fields.next, 'x');
});

test('a shots file with "shot: 1" lines and no total does not warn about the count', () => {
  const pkg = parseProjectPackage([{ name: '5_Shots.md', text: '### Shot S01-01 — Scene 1\n\nshot: 1\nsceneNumber: 1\nsceneShotNumber: 1\nshotLabel: S01-01\n\n# Storyboard\nprompt: x\n' }]);
  assert.ok(!pkg.warnings.some((warning) => /shots file says/.test(warning)), pkg.warnings.join(' | '));
});

test('readTables keys rows by the backticked header word', () => {
  const [rows] = readTables(['| `id` (ENV-…) | type (prop/product) | `name` |', '|---|---|---|', '| E1 | prop | Bowl |']);
  assert.deepEqual(rows, [{ id: 'E1', type: 'prop', name: 'Bowl' }]);
});

test('files are recognised by name, then by heading', () => {
  assert.equal(classifyPackageFile({ name: '5_Shots.md', text: '' }), 'shots');
  assert.equal(classifyPackageFile({ name: 'notes.md', text: '# Production Bible — X' }), 'bible');
  assert.equal(classifyPackageFile({ name: 'story.md', text: 'INT. ROOM - DAY\nShe waits.' }), 'script');
  assert.equal(classifyPackageFile({ name: 'readme.md', text: '# Something else' }), null);
});

test('a package is read into story, world, references and shots with codes turned into names', () => {
  const pkg = parseProjectPackage(FILES);
  assert.equal(pkg.story.title, 'The Eleventh Day');
  assert.equal(pkg.story.productionFormat, 'explainer');
  assert.equal(pkg.story.directorPersona, undefined, '"None" is empty');
  assert.equal(pkg.story.targetAudience, 'Hindi-speaking viewers');
  assert.equal(pkg.world.magicSystem, undefined, 'an empty value is left out');
  assert.deepEqual(pkg.world.glossary, [{ term: 'tithi', meaning: 'Lunar day' }]);
  assert.deepEqual(pkg.references.map((ref) => `${ref.type}:${ref.name}`), ['environment:Family Kitchen', 'character:Narrator', 'character:Dadi', 'prop:Bowl of Rice']);
  const dadi = pkg.references.find((ref) => ref.name === 'Dadi')!;
  assert.deepEqual(dadi.consistencyLocks, ['cream sari', 'silver bun']);
  assert.equal(dadi.baseAge, 70);
  assert.equal(dadi.perspective, 'full_body');
  assert.equal(pkg.references.find((ref) => ref.name === 'Narrator')!.voiceOnly, true);
  assert.deepEqual(pkg.reels, [{ name: 'Chapter 1: The Question', sceneStart: 1, sceneEnd: 2 }]);
  assert.deepEqual(pkg.researchSources.map((source) => source.url), ['https://example.org/a', 'https://example.org/b']);

  const [first, second] = pkg.shots;
  assert.equal(first.environment, 'Family Kitchen');
  assert.deepEqual(first.characters, ['Dadi']);
  assert.deepEqual(first.products, ['Bowl of Rice']);
  assert.equal(first.voiceCharacterName, 'Narrator');
  assert.equal(first.cameraPitch, 5);
  assert.equal(first.voiceoverDurationSeconds, 5.5);
  assert.equal(first.voiceChangerEnabled, false);
  assert.match(String(first.description), /ACTION: Dadi moves the bowl\.\nAUDIO/);
  assert.deepEqual(first.creativeDNAOverride, { emotionalVector: 'tender', cameraBehavior: 'locked' });
  assert.equal(first.shotTypePresetId, undefined);
  assert.equal(second.environment, undefined, 'an unknown code is not sent as a name');
  assert.deepEqual(second.characters, []);
  assert.ok(pkg.warnings.some((warning) => warning.includes('ENV-MISSING')));
});

test('the speaker is read from voiceCharacterName, and from the older voiceCharacterId line too', () => {
  const withLine = (line: string) => FILES.map((file) => (file.name === '5_Shots.md' ? { ...file, text: file.text.replace('voiceCharacterName: Narrator', line) } : file));
  assert.equal(parseProjectPackage(withLine('voiceCharacterName: Narrator')).shots[0].voiceCharacterName, 'Narrator');
  assert.equal(parseProjectPackage(withLine('voiceCharacterId: CH-NARRATOR')).shots[0].voiceCharacterName, 'Narrator', 'a package written before GEN-048');
  assert.equal(parseProjectPackage(withLine('voiceCharacterName:')).shots[0].voiceCharacterName, undefined, 'an empty line sets no speaker');
});

test('an unrecognised file is reported, not guessed at', () => {
  const pkg = parseProjectPackage([{ name: 'readme.md', text: '# Hello' }]);
  assert.ok(pkg.warnings.some((warning) => warning.includes('readme.md')));
  assert.equal(pkg.shots.length, 0);
});

test('applying a package builds the project and links the voice by reference id', () => {
  const pkg = parseProjectPackage(FILES);
  const { state, report } = applyProjectPackage(emptyState(), pkg, { now: () => 1000 });
  assert.equal(report.createdReferences, 4);
  assert.deepEqual(report.skipped, []);
  assert.equal(state.storyBible.title, 'The Eleventh Day');
  assert.match(state.storyBible.script, /^INT\. KITCHEN/);
  assert.equal(state.storyBible.creativeDNA?.directorMode, 'prestige');
  assert.equal(state.storyBible.creativeDNA?.pacingMode, 'measured', 'unset DNA fields take the default');
  assert.equal(state.storyBible.worldbuilding?.glossary.length, 1);
  assert.equal(state.storyBible.researchSources?.length, 2);
  assert.equal(state.sceneWall?.reels?.[0].sceneRange.end, 2);
  const narrator = state.references.find((ref) => ref.name === 'Narrator')!;
  assert.equal(narrator.voiceOnly, true);
  assert.equal(state.shotPrompts.length, 2);
  assert.equal(state.shotPrompts[0].voiceCharacterId, narrator.id);
  assert.equal(state.shotPrompts[0].motionPrompt, 'Move in slowly.');
  const asset = state.storyBible.extraAssets!.assets[0];
  assert.deepEqual(asset.linkedConceptIds, [state.references.find((ref) => ref.name === 'Dadi')!.id]);
  assert.deepEqual(asset.linkedShotNumbers, [2]);
});

test('importing again keeps generated images and adds nothing twice', () => {
  const pkg = parseProjectPackage(FILES);
  const first = applyProjectPackage(emptyState(), pkg, { now: () => 1000 }).state;
  const withImages: ProjectPackageState = {
    ...first,
    references: first.references.map((ref) => (ref.name === 'Dadi' ? { ...ref, imageUrl: 'file:///dadi.png' } : ref)),
    shotPrompts: first.shotPrompts.map((shot) => (shot.shot === 1 ? { ...shot, imageUrl: 'file:///s1.png' } : shot)),
  };
  const summary = summarizeProjectPackage(pkg, withImages);
  assert.equal(summary.newReferences, 0);
  assert.equal(summary.updatedReferences, 4);
  assert.equal(summary.missingReferenceImages, 2, 'the kitchen and the bowl; the narrator is never shown');
  assert.equal(summary.missingShotImages, 1);
  const { state, report } = applyProjectPackage(withImages, pkg, { now: () => 2000 });
  assert.equal(report.createdReferences, 0);
  assert.equal(state.references.length, 4);
  assert.equal(state.references.find((ref) => ref.name === 'Dadi')!.imageUrl, 'file:///dadi.png');
  assert.equal(state.shotPrompts[0].imageUrl, 'file:///s1.png');
  assert.equal(state.storyBible.researchSources?.length, 2);
  assert.equal(state.sceneWall?.reels?.length, 1);
  assert.equal(state.storyBible.extraAssets?.assets.length, 1);
  assert.equal(state.storyBible.scriptRevisions, undefined, 'an unchanged script makes no revision');
});

test('a changed script keeps the old one as a revision', () => {
  const pkg = parseProjectPackage(FILES);
  const base = emptyState();
  base.storyBible.script = 'INT. OLD - DAY';
  const { state } = applyProjectPackage(base, pkg, { now: () => 1000 });
  assert.equal(state.storyBible.scriptRevisions?.[0].script, 'INT. OLD - DAY');
  assert.equal(summarizeProjectPackage(pkg, base).replacesScript, true);
});

test('a shots file with preset names is read as ids, and unknown presets are warned about in the preview', () => {
  const shots = '# Shots\n\n## Shot 1\n\n```\nshot: 1\nprompt: Wide of the quay\ncameraMovementPreset: Dolly In\nlensPresetId: 24mm Wide\n```\n\n## Shot 2\n\n```\nshot: 2\nprompt: Close on the rope\ncameraPresetId: Panavision XL\n```\n';
  const pkg = parseProjectPackage([{ name: 'shots.md', text: shots }]);
  assert.equal(pkg.shots[0].cameraMovementPreset, 'dolly-in');
  assert.equal(pkg.shots[0].lensPresetId, '24mm');
  assert.equal(pkg.shots[1].cameraPresetId, 'Panavision XL');
  assert.ok(pkg.warnings.some((warning) => /cameraPresetId "Panavision XL" matches no preset \(shot 2\)/.test(warning)));
});

test('"none" as a camera movement is the No Movement preset, not an empty field', () => {
  const block = (shot: number, movement: string) => ['## Shot ' + shot, '', '```', 'shot: ' + shot, 'prompt: A still frame', 'lensPresetId: none', ...(movement ? ['cameraMovementPreset: ' + movement] : []), '```', ''].join(String.fromCharCode(10));
  const text = ['# Shots', '', block(1, 'none'), block(2, 'No Movement'), block(3, '')].join(String.fromCharCode(10));
  const pkg = parseProjectPackage([{ name: 'shots.md', text }]);
  assert.equal(pkg.shots[0].cameraMovementPreset, 'none');
  assert.equal(pkg.shots[1].cameraMovementPreset, 'none');
  // Left out of the file: still not set.
  assert.equal(pkg.shots[2].cameraMovementPreset, undefined);
  // For other fields "none" keeps meaning "empty".
  assert.equal(pkg.shots[0].lensPresetId, undefined);
  assert.equal(pkg.warnings.filter((warning) => warning.includes('matches no preset')).length, 0);
});

test('a shot keeps its music cue, sound cue and planned transition as notes', () => {
  const pkg = parseProjectPackage([{ name: '5_Shots.md', text: '### Shot S01-01 — Scene 1\n\nshot: 1\nprompt: x\n\nSound — Music cue: Calm acoustic strings, slow tempo; 16 s\nSound — SFX / ambience: Light wind throughout, distant birdsong from 2 s\ntransitionOut.type: CROSS_FADE\ntransitionOut.duration: 1\n' }]);
  const shot = pkg.shots[0] as Record<string, unknown>;
  assert.equal(shot.musicCue, 'Calm acoustic strings, slow tempo; 16 s');
  assert.equal(shot.sfxCue, 'Light wind throughout, distant birdsong from 2 s');
  assert.equal(shot.plannedTransition, 'cross fade, 1 s');
});

test('fields the app has no place for are reported, not dropped silently', () => {
  const pkg = parseProjectPackage([{ name: '5_Shots.md', text: '### Shot S01-01 — Scene 1\n\nshot: 1\nprompt: x\nstart: 00:00\nend: 00:08\nCatering notes: carries on from before\n' }]);
  const warning = pkg.warnings.find((entry) => /no place for/.test(entry)) || '';
  assert.match(warning, /^Shot: the app has no place for start, end, Catering notes/);
  assert.ok(!/prompt/.test(warning), 'a field that was read is not listed');
});

test('the preview shows what an import will overwrite, before and after', () => {
  const pkg = parseProjectPackage([{ name: '3_Production_Bible.md', text: '# Production Bible — X\n\n## 3. Project basics\n\n```\ntitle: New Title\nlogline: A new logline.\n```\n' }]);
  const state = { storyBible: { title: 'Old Title', logline: 'A new logline.' }, references: [], shotPrompts: [] } as unknown as ProjectPackageState;
  const summary = summarizeProjectPackage(pkg, state);
  assert.deepEqual(summary.overwrites, [{ field: 'title', before: 'Old Title', after: 'New Title' }]);
});

test('the moodboard notes in a bible become sticky notes on the Moodboard, once', () => {
  const bible = '# Production Bible — X\n\n## 3. Project basics\n\n```\ntitle: X\n```\n\nMoodboard (UI only):\n\n```\nColor Palette: Muted sage, ochre\nLighting: Soft daylight; no hard flash, no neon\nHair & Makeup: Natural, undone\nVFX: \nUncategorized:\n```\n';
  const pkg = parseProjectPackage([{ name: '3_Production_Bible.md', text: bible }]);
  assert.deepEqual(pkg.story.moodboardNotes, { color_palette: 'Muted sage, ochre', lighting: 'Soft daylight; no hard flash, no neon', hair_makeup: 'Natural, undone' });
  const state = { storyBible: {}, references: [], shotPrompts: [], sceneWall: null } as unknown as ProjectPackageState;
  const first = applyProjectPackage(state, pkg).state;
  const board = first.storyBible.categorizedMoodboard!;
  const notes = board.items.filter((item) => item.kind === 'note');
  assert.equal(notes.length, 3);
  assert.equal(notes.find((item) => item.categoryId === 'lighting')?.text, 'Soft daylight; no hard flash, no neon');
  const again = applyProjectPackage({ ...state, storyBible: first.storyBible }, pkg).state;
  assert.equal(again.storyBible.categorizedMoodboard!.items.filter((item) => item.kind === 'note').length, 3, 'importing again does not repeat the notes');
});

test('a YouTube metadata file is read into the project and a chosen title is kept on re-import', () => {
  const sheet = '# YouTube metadata — X\n\n## Titles\n\n```\n1. First\n2. Second\n```\n\nrecommended: 1\n\n## Description\n\n```\nHello.\n```\n\n## Tags\n\n```\na, b\n```\n';
  assert.equal(classifyPackageFile({ name: 'Extras/YouTube_Metadata.md', text: sheet }), 'youtube');
  const pkg = parseProjectPackage([{ name: 'YouTube_Metadata.md', text: sheet }]);
  assert.deepEqual((pkg.story.publishDetails as any).tags, ['a', 'b']);
  const state = { storyBible: {}, references: [], shotPrompts: [], sceneWall: null } as unknown as ProjectPackageState;
  const first = applyProjectPackage(state, pkg).state;
  assert.equal(first.storyBible.publishDetails?.chosenTitle, 'First');
  const picked = { ...first, storyBible: { ...first.storyBible, publishDetails: { ...first.storyBible.publishDetails!, chosenTitle: 'My own title' } } };
  assert.equal(applyProjectPackage(picked, pkg).state.storyBible.publishDetails?.chosenTitle, 'My own title');
});

test('the YouTube file thumbnail prompt becomes the brief of a thumbnail asset that has none', () => {
  const sheet = '# YouTube metadata — X\n\n## Titles\n\n```\n1. First\n```\n\nrecommended: 1\n\n## Thumbnail\n\n```\nbasedOnShot: 2\nthumbnailText: Hi\nthumbnailPrompt: a lamp at dusk, warm light\n```\n';
  const pkg = parseProjectPackage([...FILES, { name: 'YouTube_Metadata.md', text: sheet }]);
  const { state } = applyProjectPackage(emptyState(), pkg, { now: () => 1000 });
  const thumbnail = state.storyBible.extraAssets!.assets.find((entry) => entry.category === 'thumbnail')!;
  assert.equal(thumbnail.description, 'a lamp at dusk, warm light');
});

test('"Continuity context: Auto" in a shot is not reported as lost, another value is', () => {
  const shots = (value: string) => `# Shots\n\n\`\`\`\n### Shot S001-01 — Scene 1\n\nshot: 1\nprompt: a lamp\nContinuity context: ${value}\n\`\`\`\n`;
  const warn = (value: string) => parseProjectPackage([{ name: '5_Shots.md', text: shots(value) }]).warnings.filter((entry) => /Continuity context/.test(entry));
  assert.deepEqual(warn('Auto'), []);
  assert.equal(warn('Locked to shot 3').length, 1);
});

test('the "STATUS: Planned" line of a shot description is dropped, other lines and other statuses stay', () => {
  const d = '001 / S01-01 | 8s | WS\nACTION: Juno looks up.\nPlanned transition out: cross fade.\nSTATUS: Planned, unrendered.';
  assert.equal(withoutPlannedStatus(d), '001 / S01-01 | 8s | WS\nACTION: Juno looks up.\nPlanned transition out: cross fade.');
  assert.equal(withoutPlannedStatus('ACTION: x\nSTATUS: Approved by the director'), 'ACTION: x\nSTATUS: Approved by the director');
  assert.equal(withoutPlannedStatus('STATUS: Planned/unrendered.'), '');
});

test('the drawn value of a card line sets who draws the card; a shot with no card line sets nothing', () => {
  const text = '### Shot S01-01 — Scene 1\n\nshot: 1\nsceneNumber: 1\nsceneShotNumber: 1\nshotLabel: S01-01\n\n# Storyboard\nprompt: a calm dawn town square\ndescription: |\n  001 / S01-01 | 8s | WS\n  CARD: title | \"Juno and the Silent Bell\" | drawn: video\n  ACTION: Title card.\n  STATUS: Planned, unrendered.\n\n### Shot S02-01 — Scene 2\n\nshot: 2\nsceneNumber: 2\nsceneShotNumber: 1\nshotLabel: S02-01\n\n# Storyboard\nprompt: a calm dawn town square\ndescription: |\n  001 / S02-01 | 8s | WS\n  CARD: title | \"Juno and the Silent Bell\" | drawn: app\n  ACTION: Title card.\n  STATUS: Planned, unrendered.\n\n### Shot S03-01 — Scene 3\n\nshot: 3\nsceneNumber: 3\nsceneShotNumber: 1\nshotLabel: S03-01\n\n# Storyboard\nprompt: a calm dawn town square\ndescription: |\n  001 / S03-01 | 8s | WS\n  CARD: title | \"Juno and the Silent Bell\"\n  ACTION: Title card.\n  STATUS: Planned, unrendered.\n\n### Shot S04-01 — Scene 4\n\nshot: 4\nsceneNumber: 4\nsceneShotNumber: 1\nshotLabel: S04-01\n\n# Storyboard\nprompt: a calm dawn town square\ndescription: |\n  001 / S04-01 | 8s | WS\n  ACTION: Title card.\n  STATUS: Planned, unrendered.\n\n';
  const pkg = parseProjectPackage([{ name: '5_Shots.md', text }]);
  const byShot = new Map(pkg.shots.map((shot) => [shot.shot, shot]));
  assert.equal(byShot.get(1)?.textCardMode, 'model');
  assert.equal(byShot.get(2)?.textCardMode, 'app');
  assert.equal(byShot.get(3)?.textCardMode, undefined);
  assert.equal(byShot.get(4)?.textCardMode, undefined);
  assert.ok(!String(byShot.get(1)?.description).includes('STATUS'));
});

test('a prop row with a leaveOut column keeps what the picture must not show', () => {
  const text = '# Production Bible — X\n\n## 8. Props & Products\n\n| `id` | type | `name` | `description` | `prompt` | `leaveOut` |\n|---|---|---|---|---|---|\n| PROP-BELL | prop | The Great Bell | A bronze bell | bronze bell with green patina | chains, a bird |\n';
  const pkg = parseProjectPackage([{ name: '3_Production_Bible.md', text }]);
  const bell = pkg.references.find((ref) => ref.name === 'The Great Bell');
  assert.equal(bell?.leaveOut, 'chains, a bird');
});

test('importing with replaceShots drops the shots the package does not list and keeps the pictures of the ones it does (GEN-035)', () => {
  const pkg = parseProjectPackage(FILES);
  const first = applyProjectPackage(emptyState(), pkg, { now: () => 1000 }).state;
  assert.equal(first.shotPrompts.length, 2);
  const withImages: ProjectPackageState = {
    ...first,
    shotPrompts: [
      ...first.shotPrompts.map((shot) => (shot.shot === 1 ? { ...shot, imageUrl: 'file:///s1.png' } : shot)),
      { shot: 9, prompt: 'a shot added by hand', description: 'a shot added by hand', characters: [], environment: null, imageUrl: 'file:///s9.png' },
    ],
  };
  const kept = applyProjectPackage(withImages, pkg, { now: () => 2000 }).state;
  assert.deepEqual(kept.shotPrompts.map((shot) => shot.shot), [1, 2, 9], 'without the option the extra shot stays');
  const replaced = applyProjectPackage(withImages, pkg, { now: () => 2000, replaceShots: true }).state;
  assert.deepEqual(replaced.shotPrompts.map((shot) => shot.shot), [1, 2], 'with it the shot the package does not list is dropped');
  assert.equal(replaced.shotPrompts[0].imageUrl, 'file:///s1.png', 'and the listed shot keeps its picture');
});

test('the push report of the generator is left out quietly, other unknown files are still reported (GEN-030)', () => {
  const pkg = parseProjectPackage([...FILES, { name: '6_Push_Report.md', text: '# Push report' }, { name: 'notes.md', text: 'something else' }]);
  assert.ok(!pkg.warnings.some((warning) => warning.includes('6_Push_Report.md')), pkg.warnings.join(' | '));
  assert.ok(pkg.warnings.some((warning) => warning.includes('notes.md') && warning.includes('was skipped')), pkg.warnings.join(' | '));
});

test('lock states and a recognition signature in a character block are imported, and a bad lock state is warned about without losing the character', () => {
  const withStates = FILES.map((file) => (/CH-DADI/.test(file.text)
    ? { ...file, text: file.text.replace('tags: family\n', 'tags: family\nlockStates: cream sari = scene-dependent; silver bun = flexible; bad entry; a crown = flexible\nrecognitionSignature: a silver bun and a cream sari\n') }
    : file));
  const pkg = parseProjectPackage(withStates);
  const dadi = pkg.references.find((ref) => ref.name === 'Dadi')!;
  assert.equal(dadi.lockStates, 'cream sari = scene-dependent; silver bun = flexible');
  assert.equal(dadi.recognitionSignature, 'a silver bun and a cream sari');
  assert.ok(pkg.warnings.some((warning) => /Dadi: the lock state "bad entry" needs the form/.test(warning)));
  assert.ok(pkg.warnings.some((warning) => /Dadi: the lock state "a crown = flexible" needs the form/.test(warning)));
  const { state, report } = applyProjectPackage(emptyState(), pkg, { now: () => 1000 });
  assert.deepEqual(report.skipped, []);
  const imported = state.references.find((ref) => ref.name === 'Dadi')!;
  assert.deepEqual(imported.consistencyLocks, ['cream sari', 'silver bun']);
  assert.deepEqual(imported.consistencyLockStates, { 'cream sari': 'scene', 'silver bun': 'flexible' });
  assert.equal(imported.recognitionSignature, 'a silver bun and a cream sari');
  // A character without the fields has none.
  assert.equal(state.references.find((ref) => ref.name === 'Narrator')!.consistencyLockStates, undefined);
});

test('relationships in a character block are imported, and a bad entry or an unknown name is warned about without losing the character', () => {
  const withRelationships = FILES.map((file) => (/CH-DADI/.test(file.text)
    ? { ...file, text: file.text.replace('tags: family\n', 'tags: family\nrelationships: Narrator: storyteller (tells her story); Ghost: rival; no colon here; Dadi: self\n') }
    : file));
  const pkg = parseProjectPackage(withRelationships);
  const dadi = pkg.references.find((ref) => ref.name === 'Dadi')!;
  assert.equal(dadi.relationships, 'Narrator: storyteller (tells her story); Ghost: rival; Dadi: self');
  assert.ok(pkg.warnings.some((warning) => /Dadi: the relationship "no colon here" needs the form/.test(warning)));
  assert.ok(pkg.warnings.some((warning) => /Dadi: the relationship to "Ghost" names no character of this bible/.test(warning)));
  assert.ok(!pkg.warnings.some((warning) => /"Narrator"/.test(warning) && /names no character/.test(warning)), 'Narrator is a character of the bible');
  const { state, report } = applyProjectPackage(emptyState(), pkg, { now: () => 1000 });
  assert.deepEqual(report.skipped, []);
  const imported = state.references.find((ref) => ref.name === 'Dadi')!;
  assert.deepEqual(imported.relationships?.map(({ withName, kind, note }) => ({ withName, kind, note })), [
    { withName: 'Narrator', kind: 'storyteller', note: 'tells her story' },
    { withName: 'Ghost', kind: 'Rival', note: undefined },
    { withName: 'Dadi', kind: 'self', note: undefined },
  ]);
  // A character without the field has none.
  assert.equal(state.references.find((ref) => ref.name === 'Narrator')!.relationships, undefined);
});

// The film look in a package (APP-150, part 6): keys of the project-wide look block (section 9) and a key of a shot.
const withFilmLook = (look: string, shotLine = '') => {
  const bible = BIBLE.replace('## 10. Director / Creative DNA', `## 9. Project-wide look\n\n\`\`\`\n${look}\n\`\`\`\n\n## 10. Director / Creative DNA`);
  const shots = shotLine ? SHOTS.replace('shot: 1\n', `shot: 1\n${shotLine}\n`) : SHOTS;
  return FILES.map((file) => (file.name === '3_Production_Bible.md' ? { ...file, text: bible } : file.name === '5_Shots.md' ? { ...file, text: shots } : file));
};

test('a package sets the project film look from keys of the look block, by id or by name, and a shot override from its own key', () => {
  const pkg = parseProjectPackage(withFilmLook(
    'filmLook: Amber\nfilmLookSecondary: noir\nfilmLookSecondaryShare: 30\nfilmLookLayers: Mist; Light Leak\nfilmLookIntensity: 70\nfilmLookSceneAdapt: yes',
    'filmLookOverride: off | flashback',
  ));
  assert.deepEqual(pkg.warnings.filter((warning) => /film/i.test(warning)), []);
  const look = pkg.story.filmLook as Record<string, unknown>;
  assert.equal(look.primaryId, 'amber');
  assert.equal(look.secondaryId, 'noir');
  assert.equal(look.secondaryShare, 30);
  assert.equal(look.intensity, 70);
  assert.equal(look.sceneAdapt, true);
  assert.equal((look.layerIds as string[]).length, 2);
  assert.deepEqual(pkg.shots[0].filmLookOverride, { mode: 'off', reason: 'flashback' });
  assert.equal(pkg.shots[1].filmLookOverride, undefined);
  const state = emptyState();
  const applied = applyProjectPackage(state, pkg).state;
  assert.equal(applied.storyBible.filmLook?.primaryId, 'amber');
  assert.equal(applied.storyBible.filmLook?.secondaryShare, 30);
  assert.deepEqual(applied.shotPrompts.find((shot) => shot.shot === 1)?.filmLookOverride, { mode: 'off', reason: 'flashback' });
  const summary = summarizeProjectPackage(pkg, state);
  assert.match(String(summary.filmLook), /Amber/);
  assert.equal(summary.filmLookOverrides, 1);
});

// APP-239: the generator writes the keys in their own optional block, "### 9a. Film look (optional)", after the first block of section 9.
const withFilmLookBlock = (filmBlock: string, firstBlock = 'styleReferences:\nstyleWeight:\nmidjourneyParams:') => {
  const bible = BIBLE.replace('## 10. Director / Creative DNA', `## 9. Project-wide look\n\n\`\`\`\n${firstBlock}\n\`\`\`\n\n### 9a. Film look (optional)\n\n\`\`\`\n${filmBlock}\n\`\`\`\n\n## 10. Director / Creative DNA`);
  return FILES.map((file) => (file.name === '3_Production_Bible.md' ? { ...file, text: bible } : file));
};

test('the generator\'s optional 9a block sets the film look exactly like keys of the first block of section 9', () => {
  const block = 'filmLook: Amber\nfilmLookSecondary:\nfilmLookSecondaryShare:\nfilmLookLayers: Mist; Light Leak\nfilmLookIntensity: 60\nfilmLookLocked: no\nfilmLookSceneAdapt: no';
  const separate = parseProjectPackage(withFilmLookBlock(block));
  const together = parseProjectPackage(withFilmLook(block));
  assert.deepEqual(separate.warnings.filter((warning) => /film|unknown|not read/i.test(warning)), []);
  assert.deepEqual(separate.story.filmLook, together.story.filmLook);
  const look = separate.story.filmLook as Record<string, unknown>;
  assert.equal(look.primaryId, 'amber');
  assert.equal(look.intensity, 60);
  assert.equal((look.layerIds as string[]).length, 2);
});

test('a key in the 9a block wins over the same key in the first block, and a blank key there leaves the first block\'s value', () => {
  const pkg = parseProjectPackage(withFilmLookBlock('filmLook: noir\nfilmLookIntensity:', 'styleWeight: 400\nfilmLook: amber\nfilmLookIntensity: 80'));
  const look = pkg.story.filmLook as Record<string, unknown>;
  assert.equal(look.primaryId, 'noir');
  assert.equal(look.intensity, 80);
});

test('an unknown name in the 9a block is reported and left out, and an empty block changes nothing', () => {
  const wrong = parseProjectPackage(withFilmLookBlock('filmLook: Sunset Dream\nfilmLookLayers: Mist; Not A Layer\nfilmLookIntensity: 150\nfilmLookLocked: maybe'));
  const warnings = wrong.warnings.filter((warning) => /film/i.test(warning));
  assert.ok(warnings.some((warning) => /filmLook "Sunset Dream" is not a complete film look/.test(warning)), warnings.join(' | '));
  assert.ok(warnings.some((warning) => /filmLookLayers "Not A Layer"/.test(warning)));
  assert.ok(warnings.some((warning) => /filmLookIntensity "150"/.test(warning)));
  assert.ok(warnings.some((warning) => /filmLookLocked "maybe"/.test(warning)));
  assert.equal((wrong.story.filmLook as Record<string, unknown>).primaryId, undefined, 'the wrong primary is not guessed');
  const empty = parseProjectPackage(withFilmLookBlock('filmLook:\nfilmLookSecondary:\nfilmLookSecondaryShare:\nfilmLookLayers:\nfilmLookIntensity:\nfilmLookLocked:\nfilmLookSceneAdapt:'));
  assert.equal(empty.story.filmLook, undefined);
  assert.deepEqual(empty.warnings.filter((warning) => /film/i.test(warning)), []);
});

test('a package that names no film look leaves the project film look alone, and a locked project look is not replaced', () => {
  const none = parseProjectPackage(withFilmLook('styleWeight: 400'));
  assert.equal(none.story.filmLook, undefined);
  const keep = emptyState();
  keep.storyBible = { ...keep.storyBible, filmLook: { primaryId: 'noir', intensity: 50 } };
  assert.equal(applyProjectPackage(keep, none).state.storyBible.filmLook?.primaryId, 'noir');
  const incoming = parseProjectPackage(withFilmLook('filmLook: amber'));
  const locked = emptyState();
  locked.storyBible = { ...locked.storyBible, filmLook: { primaryId: 'noir', intensity: 50, locked: true, lockedPrompt: 'film look, noir text' } };
  const result = applyProjectPackage(locked, incoming);
  assert.equal(result.state.storyBible.filmLook?.primaryId, 'noir');
  assert.ok(result.report.skipped.some((line) => /project film look is locked/.test(line)));
  assert.equal(applyProjectPackage(emptyState(), incoming).state.storyBible.filmLook?.primaryId, 'amber');
});

test('bad film look names, numbers and override text are reported and left out, never guessed', () => {
  const pkg = parseProjectPackage(withFilmLook(
    'filmLook: Sparkly\nfilmLookSecondary: noir\nfilmLookLayers: Mist; Confetti\nfilmLookIntensity: 400\nfilmLookLocked: maybe',
    'filmLookOverride: dim it a bit',
  ));
  const warnings = pkg.warnings.filter((warning) => /film|Shot 1/i.test(warning)).join('\n');
  assert.match(warnings, /filmLook "Sparkly" is not a complete film look/);
  assert.match(warnings, /filmLookSecondary needs a filmLook/);
  assert.match(warnings, /filmLookLayers "Confetti" is not a film look layer/);
  assert.match(warnings, /filmLookIntensity "400" must be a number from 0 to 100/);
  assert.match(warnings, /filmLookLocked "maybe" must be yes or no/);
  assert.match(warnings, /Shot 1: filmLookOverride "dim it a bit" was not understood/);
  // The one good layer is kept, so there is still a film look (Mist alone).
  assert.equal((pkg.story.filmLook as Record<string, unknown>).primaryId, undefined);
  assert.equal(((pkg.story.filmLook as Record<string, unknown>).layerIds as string[]).length, 1);
  assert.equal(pkg.shots[0].filmLookOverride, undefined);
  // Strength override and following the project.
  assert.deepEqual(parseProjectPackage(withFilmLook('styleWeight: 1', 'filmLookOverride: strength 90')).shots[0].filmLookOverride, { mode: 'strength', intensity: 90 });
  assert.equal(parseProjectPackage(withFilmLook('styleWeight: 1', 'filmLookOverride: project')).shots[0].filmLookOverride, undefined);
});

test('the import summary counts the sound notes and the moodboard notes the import applies (APP-253)', () => {
  const shots = [
    '### Shot S01-01 — Scene 1\n\nshot: 1\nprompt: x\n\nSound — Music cue: Calm acoustic strings, slow tempo; 16 s\nSound — SFX / ambience: Light wind throughout\ntransitionOut.type: CROSS_FADE\ntransitionOut.duration: 1\n',
    '### Shot S01-02 — Scene 1\n\nshot: 2\nprompt: y\n\nSound — SFX / ambience: A door closes\n',
    '### Shot S01-03 — Scene 1\n\nshot: 3\nprompt: z\n',
  ].join('\n');
  const bible = `# Production Bible — T

## 3. Project basics

\`\`\`
title: T
\`\`\`

Moodboard (UI only):

\`\`\`
Color Palette: Muted sage, ochre
Lighting: Soft daylight
Hair & Makeup:
\`\`\`
`;
  const pkg = parseProjectPackage([{ name: '3_Production_Bible.md', text: bible }, { name: '5_Shots.md', text: shots }]);
  const summary = summarizeProjectPackage(pkg);
  assert.equal(summary.musicCues, 1);
  assert.equal(summary.sfxCues, 2);
  assert.equal(summary.plannedTransitions, 1);
  assert.equal(summary.moodboardNotes, 2, 'the two filled moodboard lines are counted, the empty one is not');
  // A package with none of them says zero, not undefined.
  const bare = summarizeProjectPackage(parseProjectPackage([{ name: '5_Shots.md', text: '### Shot S01-01 — Scene 1\n\nshot: 1\nprompt: x\n' }]));
  assert.deepEqual([bare.musicCues, bare.sfxCues, bare.plannedTransitions, bare.moodboardNotes], [0, 0, 0, 0]);
});

test('importing a package that renumbers shots remaps existing extraAsset links once and preserves package links (APP-1214)', () => {
  const existing = emptyState();
  existing.shotPrompts = [
    { shot: 1, shotId: 'id-a', prompt: 'a red kite', description: '', characters: [], environment: null, sceneSlugline: 'EXT. ROOF - DAY', sceneShotNumber: 1 } as never,
    { shot: 2, shotId: 'id-b', prompt: 'a blue door', description: '', characters: [], environment: null, sceneSlugline: 'INT. HALL - DAY', sceneShotNumber: 1 } as never,
  ];
  existing.storyBible = {
    ...existing.storyBible,
    extraAssets: {
      assets: [
        { id: 'ex-old', category: 'thumbnail', name: 'Old Thumb', imageUrl: null, createdAt: '2026-01-01', linkedShotNumbers: [1] } as never,
      ],
    },
  };
  const shotsMd = [
    '### Shot 1\n\nshot: 1\nsceneSlugline: EXT. STREET - DAY\nsceneShotNumber: 1\nprompt: a wet street\n',
    '### Shot 2\n\nshot: 2\nsceneSlugline: EXT. ROOF - DAY\nsceneShotNumber: 1\nprompt: a red kite\n',
    '### Shot 3\n\nshot: 3\nsceneSlugline: INT. HALL - DAY\nsceneShotNumber: 1\nprompt: a blue door\n',
  ].join('\n');
  const bibleMd = `# Production Bible — T

## 15. Marketing / extra deliverables

| \`category\` | \`name\` | \`linkedConceptIds\` | \`linkedShotNumbers\` | \`linkedScriptExcerpt\` | \`aspectRatio\` |
|---|---|---|---|---|---|
| poster | New Poster | | 2 | | 16:9 |
`;
  const pkg = parseProjectPackage([{ name: '3_Production_Bible.md', text: bibleMd }, { name: '5_Shots.md', text: shotsMd }]);
  const result = applyProjectPackage(existing, pkg, { now: () => 1000 });
  const oldThumb = result.state.storyBible.extraAssets!.assets.find((entry) => entry.name === 'Old Thumb')!;
  const newPoster = result.state.storyBible.extraAssets!.assets.find((entry) => entry.name === 'New Poster')!;
  assert.deepEqual(oldThumb.linkedShotNumbers, [2], 'existing link follows shot id-a from 1 -> 2');
  assert.deepEqual(newPoster.linkedShotNumbers, [2], 'package link stays at its new shot number 2');
});
