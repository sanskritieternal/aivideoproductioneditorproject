# AUTEUR_SCRIPT_STUDIO

## What it is for

Write a script in a small text format, let the AI propose changes as cards, check a clip against it and export it for a video model.

MCP script studio.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-AUTEUR_SCRIPT_STUDIO-01 | Edit the script in place (Live) or as plain text (Source), with find, replace and format | Fully implemented | IMPROVE | Works and refuses changes that break the format; typing reaches the project only when the box loses focus. | src/workspaces/AuteurScriptStudioWorkspace.tsx:405-430, src/auteurScript/ui/LiveView.tsx |
| FT-AUTEUR_SCRIPT_STUDIO-02 | See the script as a graph and as a timeline | Fully implemented | KEEP | Read-only views of the same text. | src/workspaces/AuteurScriptStudioWorkspace.tsx |
| FT-AUTEUR_SCRIPT_STUDIO-03 | See mistakes and softer notes, and ask the AI for suggestions | Fully implemented | KEEP | Rules are tested and a click goes to the line. | src/auteurScript/linter.ts, src/auteurScript/audit.ts, src/workspaces/AuteurScriptStudioWorkspace.tsx:409-415 |
| FT-AUTEUR_SCRIPT_STUDIO-04 | Ask the AI for changes and accept or refuse each card | Fully implemented | IMPROVE | Safe and clear, but there is no Accept all and no Stop. | src/auteurScript/ui/ChangeCards.tsx:46-48, src/auteurScript/ui/useAuteurStudio.ts:74-90 |
| FT-AUTEUR_SCRIPT_STUDIO-05 | Export with ready or own recipes and rewrite for a video model | Fully implemented | KEEP | The text can be copied or saved, and recipes are kept in the project. | src/auteurScript/exportRecipes.ts, src/auteurScript/ui/ExportView.tsx |
| FT-AUTEUR_SCRIPT_STUDIO-06 | Check a clip against the beats, correct cells and compare two checks | Fully implemented | EXPAND | Works with a file or an address; a clip already in the project cannot be chosen. | src/auteurScript/ui/EvalView.tsx |
| FT-AUTEUR_SCRIPT_STUDIO-07 | Keep branches and take changes from one to another as cards | Fully implemented | KEEP | Text of each branch is kept in the project. | src/auteurScript/ui/useAuteurStudio.ts |
| FT-AUTEUR_SCRIPT_STUDIO-08 | Save, load and delete scripts in the Library | Partially implemented | IMPROVE | Delete and saving under an old name destroy a saved script without a question. | src/workspaces/AuteurScriptStudioWorkspace.tsx:212-219, 267, src/auteurScript/scriptLibrary.ts:30-54 |
| FT-AUTEUR_SCRIPT_STUDIO-09 | Go back to an earlier version | Fully implemented | IMPROVE | Works; own and safety copies can never be removed, so the project only grows. | src/auteurScript/versionHistory.ts:9-49 |
| FT-AUTEUR_SCRIPT_STUDIO-10 | Use the project's script or shots here, or make shots from the beats | Missing | ADD | The page receives the project's script and shots and throws both away. | src/workspaces/AuteurScriptStudioWorkspace.tsx:507-509 |
| FT-AUTEUR_SCRIPT_STUDIO-11 | Let an AI agent work on this page | Fully implemented | KEEP | The page offers its main actions as tools with the same rules. | src/auteurScript/ui/useAuteurStudio.ts |
| FT-AUTEUR_SCRIPT_STUDIO-12 | Ask for change cards, accept or refuse, recipes, check a clip | Unable to verify | IMPROVE | Wrong confirm text; page handlers not read. | src/mcp/modules/auteurScriptTools.ts:19-26 |

## How data moves

- In: typed text, the chosen text model, Gemini for the clip check. Out: everything is saved in the project as auteurScript. The only way out to the rest of the app is copy or download.
- Tool > live page > script store.

## Works well, keep

- AI never changes the script without an accepted card
- A change that would break the format is refused with a reason
- Prices are shown beside the paid buttons
- Very well tested core
- Model answers become cards, not direct changes

## In use

- A new project starts with an example script that passes its own check
- Text without section names leaves Live empty with no hint
- Undo works only for changes made in Live

## Overlaps

- **SCRIPTFLOW and the Script Generator**: AI help with writing a script Suggestion: Keep apart, as the owner decided; add hand-over in both directions. (src/auteurScript/aiCoWriter.ts)

## Missing

- Import of the project's script
- Beats to storyboard shots
- Checking a filmed shot from the project
- Accept all, and Stop

## Improvements, best first

- Add "Take the project's script" and "Make shots from the beats"
- Ask before Delete and before replacing a saved script
- Save typed text after a short pause, not only when the box loses focus
- Show a hint when text has no section names
- Keep the action's confirm text

## Tests

- About 190 tests over ten files cover the parser, rules, cards, exports, library and history. The page itself has no test.
- auteurScriptTools test exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0125 | P2 | Auteur Library: Delete and saving under an old name destroy a saved script without a question | one reader only | src/workspaces/AuteurScriptStudioWorkspace.tsx:267 |
| F-0126 | P2 | Auteur Script Studio is cut off from the project's script and shots | one reader only | src/workspaces/AuteurScriptStudioWorkspace.tsx:508 |
| F-0512 | P3 | Auteur 'accept card' tool tells the agent it runs a local command and drops the real rule | one reader only | src/mcp/livePageTools.ts:97 |
| F-0513 | P3 | Text typed in Auteur reaches the project only when the box loses focus | one reader only | src/workspaces/AuteurScriptStudioWorkspace.tsx:429 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
