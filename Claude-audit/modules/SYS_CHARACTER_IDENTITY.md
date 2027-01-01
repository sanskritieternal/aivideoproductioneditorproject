# SYS_CHARACTER_IDENTITY

## What it is for

The character sheet window: who a character is, how the character looks, the pictures that keep the look the same in every shot, the wardrobe and the history of changes.

Reads and writes character relationships, outfits and ages as plain text lines.

One locked voice per character, with consent records for cloned or designed voices.

Character sheet prompts, consistency locks, change history, notes in prompts, reference rules, approval and ranking of references.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_CHARACTER_IDENTITY-01 | Write the biography and relationships, and choose if notes go into prompts | Fully implemented | KEEP | Saved on the character; the switch is off by default, as the owner decided. | src/workspaces/project-hub/CharacterSheetModal.tsx:452, src/workspaces/project-hub/CharacterSheetModal.tsx:457, src/workspaces/project-hub/CharacterSheetModal.tsx:513 |
| FT-SYS_CHARACTER_IDENTITY-02 | Auto Profile fills the biography with AI | Partially implemented | IMPROVE | It fills the fields but also writes over what the person typed. | src/workspaces/project-hub/ConceptPhase.tsx:1262, src/workspaces/project-hub/useConceptPhase.ts:1304 |
| FT-SYS_CHARACTER_IDENTITY-03 | Look: description, view, background and recognition signature | Fully implemented | KEEP | Saved on the character and used in the prompts. | src/workspaces/project-hub/CharacterSheetModal.tsx:573, src/workspaces/project-hub/CharacterSheetModal.tsx:613 |
| FT-SYS_CHARACTER_IDENTITY-04 | Consistency locks with a state and automatic history | Fully implemented | KEEP | Free-text locks have states and changes are logged; the functions have tests. | src/workspaces/project-hub/CharacterSheetModal.tsx:624, src/services/characterLocks.test.ts |
| FT-SYS_CHARACTER_IDENTITY-05 | Make or upload turnarounds, expressions, poses, material swatches and a scale picture | Fully implemented | IMPROVE | Pictures are made and saved, but edits made during a run are lost and the spending limit does not count them. | src/workspaces/project-hub/CharacterSheetModal.tsx:701, src/workspaces/project-hub/CharacterSheetModal.tsx:787, src/workspaces/project-hub/CharacterSheetModal.tsx:892, src/workspaces/project-hub/useConceptPhase.ts:1744 |
| FT-SYS_CHARACTER_IDENTITY-06 | Sheet tab: one wide three-view picture used by the storyboard | Fully implemented | KEEP | Shots prefer this sheet over the base picture, and this route respects the spending limit. | src/workspaces/project-hub/CharacterSheetModal.tsx:1137, src/workspaces/project-hub/useConceptPhase.ts:1578, src/workspaces/project-hub/useWardrobeMatching.ts:265 |
| FT-SYS_CHARACTER_IDENTITY-07 | Creature tab: step by step creature workshop | Fully implemented | KEEP | Each step stores its picture on the character and is counted for the limit. | src/workspaces/project-hub/CharacterSheetModal.tsx:1148, src/workspaces/project-hub/useConceptPhase.ts:1652 |
| FT-SYS_CHARACTER_IDENTITY-08 | Generate angles for one character or the whole cast | Partially implemented | IMPROVE | Angles are made with a notice about failed ones, but the main picture becomes the left side view. | src/workspaces/project-hub/CharacterSheetModal.tsx:380, src/workspaces/project-hub/useConceptPhase.ts:1501, src/workspaces/project-hub/useConceptPhase.ts:1673 |
| FT-SYS_CHARACTER_IDENTITY-09 | Generate 1 to 7 outfits from the script | Partially implemented | REDESIGN | It replaces all old outfits and often makes fewer than asked. | src/workspaces/project-hub/CharacterSheetModal.tsx:1165, src/workspaces/project-hub/useConceptPhase.ts:1377 |
| FT-SYS_CHARACTER_IDENTITY-10 | Edit an outfit: clothing pictures, garment pieces, regenerate, angles | Partially implemented | IMPROVE | Everything is saved, but an outfit keeps no earlier version of its picture. | src/workspaces/project-hub/ConceptPhase.tsx:1379, src/workspaces/project-hub/useConceptPhase.ts:1248, src/workspaces/project-hub/useConceptPhase.ts:1439, src/workspaces/project-hub/useConceptPhase.ts:1764 |
| FT-SYS_CHARACTER_IDENTITY-11 | Age versions of a character | Fully implemented | IMPROVE | Makes one picture per age; the run has no Stop button. | src/workspaces/project-hub/ConceptPhase.tsx:1721, src/workspaces/project-hub/useConceptPhase.ts:119 |
| FT-SYS_CHARACTER_IDENTITY-12 | Pick a voice from eight engines and chat with the character | Fully implemented | KEEP | The voice profile is saved on the character and used for speech; the voice calls themselves were not run. | src/workspaces/project-hub/ConceptPhase.tsx:1299, src/workspaces/project-hub/ConceptPhase.tsx:1306, src/services/characterVoice.ts:181 |
| FT-SYS_CHARACTER_IDENTITY-13 | Versions tab and change history | Fully implemented | KEEP | Earlier base pictures can be chosen again and changes are listed. | src/workspaces/project-hub/CharacterSheetModal.tsx:1556, src/workspaces/project-hub/CharacterSheetModal.tsx:1594 |
| FT-SYS_CHARACTER_IDENTITY-14 | Write relationships between characters and use them in shots | Fully implemented | KEEP | Text becomes a clean list, and unknown names are pointed out. | src/services/characterRelationships.ts:42, src/services/characterRelationships.ts:73, src/workspaces/project-hub/CharacterSheetModal.tsx |
| FT-SYS_CHARACTER_IDENTITY-15 | Outfits, ages and outfit choices as text for the script package | Backend only | KEEP | Used by the generator and the import, not by a screen of its own. | src/services/characterWardrobe.ts:17, src/services/characterWardrobe.ts:53, src/services/projectPackage.ts, src/scriptgen/shots.ts |
| FT-SYS_CHARACTER_IDENTITY-16 | Pick, lock and remove a character voice on any engine | Fully implemented | KEEP | Saved in the reference's voiceProfile; old ElevenLabs fields are migrated and removed together. | src/components/CharacterVoicePicker.tsx:47, src/services/characterVoice.ts:197, src/services/characterVoice.ts:207 |
| FT-SYS_CHARACTER_IDENTITY-17 | Manage, compare, export and import character voices, with consent questions | Fully implemented | KEEP | Patches the references and records consent; paid steps not run live. | src/components/CharacterVoicesDialog.tsx:53, src/components/VoiceConsentCard.tsx:13 |
| FT-SYS_CHARACTER_IDENTITY-18 | Choose which character speaks a shot automatically | Partially implemented | IMPROVE | Substring matching and a first-character fallback. | src/services/dialogueRoute.ts:79 |
| FT-SYS_CHARACTER_IDENTITY-19 | Make turnaround, expression, pose, swatch, scale, three-view sheet and creature prompts | Fully implemented | KEEP | Clear prompts; the sheet render is spend-checked and saved on the reference. | src/services/characterSheetPrompts.ts:99-149, src/utils/characterSheet.ts:52-152, src/workspaces/project-hub/useConceptPhase.ts:1561-1590 |
| FT-SYS_CHARACTER_IDENTITY-20 | Set lock states and keep a change history | Fully implemented | KEEP | Owner-decided behaviour, pure and tested. | src/services/characterLocks.ts:36-104, src/services/characterHistory.ts:53-129 |
| FT-SYS_CHARACTER_IDENTITY-21 | Put character notes into prompts when switched on | Partially implemented | IMPROVE | Works for Latin names only. | src/services/characterPromptNotes.ts:18-78 |
| FT-SYS_CHARACTER_IDENTITY-22 | Approve, lock, prioritise and rank reference pictures, by name or by a text model | Fully implemented | KEEP | Falls back safely to name matching and ignores unknown ids. | src/services/referenceRanking.ts:202-240, src/services/referenceApproval.ts:46-62, src/workspaces/ProjectHubWorkspace.tsx:3904 |
| FT-SYS_CHARACTER_IDENTITY-23 | Rename a reference without breaking shot links | Fully implemented | KEEP | Links by id and does not rewrite free text. | src/services/referenceLinks.ts:41-70, src/services/referenceRename.ts:30-71 |

## How data moves

- In: the character in the reference list, the script text, uploads and provider pictures. Every edit goes at once to the reference list of the project (updateCharacterReference), including outfits, angles, sheet pictures, locks and history. Out: useWardrobeMatching.ts sends characterSheetUrl, or else imageUrl, plus the chosen outfit picture to every storyboard frame; the same pictures go to video models that take references.
- Text from the character sheet or a script package becomes lists on the reference, saved with the project.
- Choices are written to project references (voiceProfile and legacy ids) and read by narrator, dialogue, ScriptFlow and prompt facts.
- Fields live on ReferenceItem and ShotPrompt in the project; ranking defaults and weights are in localStorage; ranking sends shot text and reference names to the chosen provider.

## Works well, keep

- The base picture keeps versions, so a bad main picture can be put back from the Versions tab.
- Angle runs report which angles failed and why, for one character and for the whole cast.
- Locks and history are pure functions with their own tests.
- Character sheet and creature renders respect the spending limit.
- Lines that cannot be read are returned to the caller, not dropped in silence
- Consent asked before cloning or design
- Migration does not bring a removed voice back
- Keys are sent only to the provider's own address
- Ranking treats shot text as data

## In use

- Six tabs in a large window over the page; the left column always shows the main picture and the angle library.
- Buttons change their text while running, but most stay clickable.
- The close button is only a times sign without a name, and Escape does not close the window.
- Opening the sheet writes the default angle choice into a character that has none (CharacterSheetModal.tsx:133-158).

## Overlaps

- **Outfits, Angles and Ages tabs on the Concept page**: The same wardrobe and angle tools appear on the page and in the window Suggestion: Keep both places if wanted, but draw them with one shared component, because the count choice exists only in the window. (src/workspaces/project-hub/ConceptPhase.tsx:1379, src/workspaces/project-hub/CharacterSheetModal.tsx:1165)

## Missing

- Keep, add or replace choice when new outfits are made.
- Earlier versions of outfit pictures.
- A front view in the default angle set, and a rule that the base picture stays the main picture.
- A price and a Stop button for runs over the whole cast.
- A check that shows which shots use an outfit before it is deleted.
- Unicode-safe name matching

## Improvements, best first

- In handleGenerateCharacterAngles keep ref.imageUrl and store only the angle list; offer Set as main picture separately.
- In handleGenerateCharacterOutfits append the new outfits, or ask Replace or Add when outfits exist.
- Use the number the user picked as the outfit count; use the script only for ideas.
- Let the sheet jobs update one entry inside the newest character data instead of writing a full old copy.
- Turn the window into a real dialog: focus, Escape and a named close button.
- None found in the part I read
- Use whole-name matching and ask when unsure
- Use Unicode folding in notes and text match
- Show why the model ranking fell back

## Tests

- characterHistory, characterLocks, characterSheetPrompts, referenceApproval, characterStartOver and angleFailureNotice are tested. No test covers what happens to the main picture after angles, to old outfits after Generate Outfits, or the outfit count.
- characterRelationships.test.ts, and src/scriptgen/wardrobe.test.ts for outfits.
- characterVoice and picker are well covered; the substring case is not.
- Locks, history, notes, sheet prompts, ranking and links have tests; none found with non-Latin names for notes (test names not all read).

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0083 | P1 | Similar names send the wrong character, place or prop picture to a shot | confirmed | src/workspaces/project-hub/conceptMatching.ts:6 |
| F-0084 | P1 | A child whose age is only in the Age field is drawn in underwear or a swimsuit | confirmed | src/workspaces/project-hub/referencePrompts.ts:123 |
| F-0085 | P1 | Generate Angles makes the left side view the character's main picture | confirmed | src/workspaces/project-hub/useConceptPhase.ts:1531 |
| F-0403 | P2 | Character notes go to the wrong character when names are in Hindi | confirmed | src/services/characterPromptNotes.ts:18 |
| F-0404 | P2 | The speaking character is matched by part of a name, so 'Joanna' can be spoken in Ann's voice | confirmed | src/services/dialogueRoute.ts:83 |
| F-0405 | P2 | Edits made during a sheet picture run are lost | confirmed | src/workspaces/project-hub/CharacterSheetModal.tsx:247 |
| F-0406 | P2 | A pause while typing a name can move another character's shots | confirmed | src/workspaces/project-hub/useConceptPhase.ts:187 |
| F-0407 | P2 | 'Start over from the text', batches and the agent draw characters with a different prompt | partly right | src/workspaces/project-hub/useConceptPhase.ts:237 |
| F-0408 | P2 | Auto Profile writes over the biography the person typed | confirmed | src/workspaces/project-hub/useConceptPhase.ts:1315 |
| F-0409 | P2 | The number of outfits asked for is ignored when the script names few clothes | confirmed | src/workspaces/project-hub/useConceptPhase.ts:1387 |
| F-0628 | P3 | The character sheet cannot be closed with Escape and is not announced as a window | one reader only | src/workspaces/project-hub/CharacterSheetModal.tsx:372 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
