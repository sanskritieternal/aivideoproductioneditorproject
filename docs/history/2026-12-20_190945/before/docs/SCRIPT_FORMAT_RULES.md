<!-- guide: writers | title: Script format rules | order: 4 | summary: How to write scene headings so scenes and shots are counted and linked correctly. -->

# Script Format Rules

How to write a script so it parses correctly in this app: scene counting, the
Scene Wall, Director shot breakdowns, and shot-to-scene linking all depend on
the script's scene headings (sluglines) being formatted the way this doc
describes.

The script itself is stored as plain text (`storyBible.script`). There is no
JSON/scene-object schema — scenes are detected from the text by regex, mainly
in `src/utils/directorScenes.ts`.

## The rules

1. **Every scene starts with a slugline on its own line.** This is what
   `isSceneHeading()` (`src/utils/directorScenes.ts`) uses to split the script
   into scenes. Accepted forms (case-insensitive, but conventionally typed in
   CAPS):

   ```
   INT. LOCATION - TIME
   EXT. LOCATION - TIME
   INT./EXT. LOCATION - TIME   (or EXT./INT.)
   I/E. LOCATION - TIME
   EST. LOCATION - TIME
   ```

   An optional scene number prefix is fine: `12 EXT. ROOF - NIGHT` or
   `12A. INT. ROOM`.

   Also accepted:

   - `EST.` as a slugline (for example `EST. CITY - DAWN`).
   - A `SCENE:` or `[SCENE]` prefix before a slugline, for example `SCENE 3: INT. ROOM - DAY`.
   - German sluglines: `INNEN` / `AUSSEN` / `AUẞEN` in capitals with no dot (`INNEN KÜCHE – TAG`), or with a dot in any case (`Innen. Küche`). Mixed case without a dot (`Innen Küche`) is not a slugline.
   - Scene markers that are not sluglines still start a new scene: `Scene 3`, `Szene 3:`, `## Scene 3 — Harbour`, `Sequence 2`, `Chapter 2`, `Kapitel 2`, `Bild 4` and `SC. 4`.

   ⚠️ The script word and scene count on the Project hub counts only lines that
   start with `INT.`, `EXT.`, `INT/EXT.`, `EXT/INT.` or `I/E.`. The dot is
   required, and a number in front is not counted. `EST.`, `INT` without a dot,
   numbered sluglines (`12 EXT. ROOF`) and scene markers still split the script
   into scenes for Director and Scene Wall, but they are not in that count.
   Write `INT.`/`EXT.` with the dot and no number if you want the count to match.

2. **Keep sluglines short (≤90 characters) and non-blank.** Lines longer than
   90 characters are rejected as headings outright — keep it to location +
   time, not a paragraph.

3. **The slugline must be the whole line**, not embedded mid-sentence. The
   match is anchored at the start of the line.

   ```
   ✅ INT. KITCHEN - DAY
   ❌ She walks into the kitchen. INT. KITCHEN - DAY. It's messy.
   ```

4. **Character names in ALL CAPS on their own line, directly above their
   dialogue.** Not enforced by the scene parser itself, but expected by every
   AI feature that reads the script (Script Doctor, "What's next?", scene
   analysis).

5. **No sluglines at all → the whole script becomes one scene** (`SCENE 1`).
   Not an error, but you lose per-scene breakdowns, Scene Wall cards, and
   Director shot mapping granularity.

6. **Avoid writing "Intro"/"Extra"/"Established" at the very start of an
   action line.** The parser uses word boundaries so these don't get
   mistaken for `INT`/`EXT`/`EST`, but it's worth double-checking unusual
   phrasing.

7. **PDF imports need real screenplay formatting.** The PDF importer
   (`src/services/pdfParsingService.ts`) accepts sluglines with or without the
   period (`INT`/`INT.`, `EXT`/`EXT.`, `INT/EXT`, `I/E`), numbered or not, and
   relies on left-margin alignment matching your
   action lines. A properly exported screenplay PDF (Final Draft, Fade In,
   etc.) satisfies this automatically; a scanned/loosely formatted PDF may
   not.

## Where to add your script in the app

Project tab → **Script phase** → **Editor** mode (the default manual mode,
toggled next to "AI Writer"). You can:

- Type or paste directly into the editor.
- Import a file (PDF, DOCX, XLSX/XLS, CSV, TXT, MD, JSON) via the **Import**
  menu.
- Use **PDF → Scene Wall (1 click)** to import a PDF straight into the Scene
  Wall.
- Use **Images → Script** to generate a script from reference images.

## Example: correctly formatted script

```
INT. APARTMENT - KITCHEN - MORNING

SARAH (28, paramedic, exhausted) pours coffee with shaking
hands. A phone buzzes on the counter. She ignores it.

The buzzing stops. Then starts again.

SARAH
(to herself)
Not today.

She silences the phone and takes a long sip.

EXT. APARTMENT BUILDING - STREET - MORNING

Sarah steps outside, keys jingling. A CAR HORN blares.
JASON (30s, her brother, rumpled suit) leans out of a
parked car.

JASON
You're not answering your phone.

SARAH
I noticed.

JASON
Mom's in the hospital.

Sarah freezes mid-step.

INT./EXT. JASON'S CAR - DRIVING - MORNING

Sarah slides into the passenger seat. Jason pulls out fast.

SARAH
What happened?

JASON
She fell. They're saying it's bad.

Silence. Sarah stares out the window, jaw tight.

INT. HOSPITAL - WAITING ROOM - DAY

Sarah and Jason sit under harsh fluorescent light. A
DOCTOR approaches, clipboard in hand.

DOCTOR
Family of Eleanor Hayes?

Sarah stands immediately.
```

This parses into exactly 4 scenes, numbered 1–4 in script order, each with its
slugline and full scene body captured correctly:

1. `INT. APARTMENT - KITCHEN - MORNING`
2. `EXT. APARTMENT BUILDING - STREET - MORNING`
3. `INT./EXT. JASON'S CAR - DRIVING - MORNING`
4. `INT. HOSPITAL - WAITING ROOM - DAY`

## Reference: where this is implemented

- `src/utils/directorScenes.ts` — the main scene-boundary parser
  (`isSceneHeading`, `splitScriptIntoScenes`, `splitScenesForDirector`). Used
  by Director shot breakdowns, agent tools, and the Script phase UI.
- `src/services/pdfParsingService.ts` — PDF-import-time scene heading
  detection (`SCENE_HEADING_REGEX`, period optional) combined with page
  layout (margin) analysis.
- `src/data/sceneWallTypes.ts` — slugline extraction (`parseSluglinesFromScript`)
  and reconciliation (`buildSceneWallFromProjectContext`) for the Scene Wall
  UI.
- `src/services/autoCutService.ts` — a simpler heading pattern used to split
  script text into "beats" for auto-cut editing.

## Appendix — generated reference (rebuilt by build_docs)

This appendix is rebuilt from the app source by the build script. Do not edit between the markers. Every field, option and tool the app reads is listed here; the sections above explain them.

### package

<!-- BEGIN GENERATED: package -->
| File | Mentions in source | Found in |
|---|---|---|
| `1_Brief.md` | 5 | `src/scriptgen/checker/core.ts`, `src/scriptgen/folderImport.ts`, `src/scriptgen/package.ts`, `src/workspaces/script-generator/WizardWorkspace.tsx` |
| `2_Research.md` | 5 | `src/scriptgen/checker/core.ts`, `src/scriptgen/folderImport.ts`, `src/scriptgen/package.ts`, `src/workspaces/script-generator/ResearchStep.tsx` |
| `3_Production_Bible.md` | 78 | `src/scriptgen/bible.ts`, `src/scriptgen/checker/core.ts`, `src/scriptgen/checker/filmLookCases.ts`, `src/scriptgen/fieldGuide.ts` |
| `5_Shots.md` | 57 | `src/analysisTools/VideoBreakdownTool.tsx`, `src/scriptgen/checker/core.ts`, `src/scriptgen/checker/filmLookCases.ts`, `src/scriptgen/fieldGuide.ts` |
| `Extras/Instagram_caption.md` | 3 | `src/scriptgen/extraIds.ts`, `src/services/extraDocuments.ts` |
| `Extras/YouTube_Metadata.md` | 5 | `src/scriptgen/checker/youtube.ts`, `src/scriptgen/extras.ts`, `src/scriptgen/fieldGuide.ts`, `src/scriptgen/folderImport.ts` |
<!-- END GENERATED: package -->

### sections

<!-- BEGIN GENERATED: sections -->
- `3. Project basics`
- `4. Universe`
- `5. Map & Factions`
- `6. Places / Environments`
- `7. Characters`
- `8. Props & Products`
- `9. Project-wide look`
- `10. Director / Creative DNA`
- `13. Chapters`
- `14. Research sources`
<!-- END GENERATED: sections -->
