# Architecture and data

Version 4.0.20, commit 9dfbd074.

## How to read this

| Label | Meaning |
|---|---|
| **Fact** | Checked in code (file and line), or taken from a finding (F-number). "Read" means checked in code, not run. |
| **Seen running** | Listed in the live checks (L1 to L14). All used stand-in providers. |
| **Inference** | My conclusion from the facts. |
| **Proposal** | What I suggest. Nothing here is built. |

- Nothing was checked with a real provider key.
- "One reader only" means the finding has not had a second check.
- Full findings are in [data/backlog.json](data/backlog.json). Page by page detail is in [modules/](modules/). Feature decisions are in [02_Features_and_decisions.md](02_Features_and_decisions.md).

## The short version

- The app is one Electron program. The screen part (the "page") holds almost all the logic and almost all the project data while it is open. The main process writes files and runs native tools.
- The good parts of saving are real: the project file is written carefully, with a backup and a history.
- The weak part is what happens before that write. Media files are named by shot number, one bad file stops the whole save, and much work lives outside the project file.
- Several groups of serious findings share a few causes. Fixing the causes is better than fixing each finding alone.

## Size

| Item | Value |
|---|---|
| Stack | Electron 45, React 18, TypeScript, Vite |
| Non-test lines | about 440,000 |
| `src/App.tsx` | 11,070 lines: 93 effects, 77 callbacks, 28 state values, 47 pages loaded on demand |
| Main process request handlers | 242 |
| MCP (agent) tools registered at run time | 913, from 59 tool modules and two other lists |
| Tests | 7,910: 7,904 pass, 1 fails (a speed limit that passed alone), 5 skipped |

## The processes

| Part | What it does | Where |
|---|---|---|
| Page (renderer) | All screens, project state, undo, save preparation, calls to AI providers, the agent tool code | `src/` |
| Preload | The only door between page and main process | `electron/preload.js` |
| Main process | Files, project write, key store, ffmpeg export, local AI workers, agent processes | `electron/main.js` (1,499 lines) and about 130 other files beside it |
| Request bridge | A local address (127.0.0.1, with a token) that sends the page's https calls to providers | `src/desktopNetworkProxy.ts`, `electron/secure-network-proxy.js` |
| Agent server | A local address (port 47820, with a token) for MCP and REST | `electron/studio-mcp-server.js` |
| Stdio bridge | Lets an outside agent program talk to that server | `electron/studio-mcp-stdio.js` |
| Hosted portal (optional) | Web sign-in, billing, stored customer keys | `api/`, `server/byok/`, `src/portal/` |

**Facts, safety of the window.** The page is sandboxed, has no direct access to Node, and is isolated (`electron/main.js:165-168`). Every request to the main process is checked to come from the app's own main window (`electron/ipc-sender-guard.js`, installed at `electron/main.js:26`). This is a strength.

**Portal.** I treat it as not in active use. That is an assumption. You decided on 2026-12-02 that the web app keeps selling the trial, the licence and hosted credits (`tracker/APP.md:188`), but I have not seen whether anyone pays there today. Its findings are low priority and one reader only (for example F-0655 to F-0663). See [modules/SYS_HOSTED.md](modules/SYS_HOSTED.md).

## Main layers

| Layer | Real paths |
|---|---|
| Shell and state | `src/App.tsx`, `src/hooks/`, `src/config/` |
| Pages | `src/workspaces/`, `src/components/`, and feature folders such as `src/series/`, `src/scriptgen/`, `src/setdesign/`, `src/motion/`, `src/reel/` |
| Services (saving, providers, jobs, cost) | `src/services/` |
| Data shapes | `src/types.ts` (2,773 lines) |
| Agent tools | `src/mcp/`, `src/mcp/modules/`, `src/services/projectAgentTools.ts`, and a list inside `src/App.tsx:7259` |
| Desktop side | `electron/` |

## Today

```mermaid
flowchart TB
  subgraph Page["Page (renderer)"]
    UI["Pages and panels"]
    APP["App.tsx: most project state, undo, save, tool wiring"]
    PS["Page-owned state (some pages keep their own)"]
    SAVE["projectService.saveProjectToFolder"]
    TOOLS["Agent tools: three lists"]
    LS[("localStorage")]
    IDB[("IndexedDB")]
  end
  subgraph Main["Main process"]
    IPC["IPC handlers"]
    W["Project writer"]
    SEC["Key store"]
    MCP["Agent server"]
    NAT["ffmpeg, local AI, agents"]
  end
  subgraph Disk["Disk"]
    PF["project.json, backup, history"]
    MF["media/ files named by shot number or position"]
    UD["App data folder"]
  end
  AG["Outside agents"] --> MCP --> TOOLS
  UI --> APP
  UI --> PS
  PS --> LS
  PS --> IDB
  TOOLS --> APP
  APP --> SAVE --> IPC --> W --> PF
  W --> MF
  IPC --> SEC --> UD
  IPC --> NAT
  UI -->|https through local bridge| PR["AI providers"]
```

## State management

**Facts.**
- There is no state library. Project state is held in `App.tsx` as React state.
- Undo is kept per value, not for the project as a whole: media, clips, story bible, references and shots each have their own history (`src/App.tsx:959-1058`).
- Some pages keep their own stores (Photo, the set design command bus, Music Video, batch runs).
- Extra data from pages and agents goes into one open bag, `moduleExtras` (`src/App.tsx:972`), for example `soundMix`, `compositions`, `markers`.

**Inference.** There is no single place that says "this is the open project, and only these commands may change it". That is why the findings on undo (F-0049, F-0186, F-0366, and F-0383, one reader only) and on late results (below) look so alike.

## How a project is saved

**Facts.**
1. Autosave starts 20 seconds after an edit, at least 60 seconds apart. It needs a project folder.
2. The page builds a snapshot. `saveProjectToFolder` (`src/services/projectService.ts:818`) turns each picture, clip and sound address into a file path, reading the bytes where needed.
3. It sends the project object and the files to the main process (`src/services/projectService.ts:1639`).
4. The main process writes the media files, then `project.json` (`electron/main.js:428-445`).
5. `project.json` goes to a temporary file, is read back and parsed, the old good file becomes the backup, a compressed history copy is kept, then the new file replaces it (`electron/project-file-recovery.js:91-130`).

**Seen running.** Close and reopen kept cast, shots, pictures, clips and timeline the same (L2). With 500 shots, a save took 5.9 s, and 4.4 s again with nothing changed; `project.json` was 0.35 MB (L12).

**Schema (file format).**
- Version 2. The list of upgrade steps is empty (`src/services/projectSchema.ts:13,53`).
- A file from a newer version opens read-only. Unknown top-level keys are kept and written back.
- I noticed that the list of known keys does not name `cueTimeline`, `choreography` or `auteurScript`, although the saver writes them (`src/services/projectSchema.ts:16-24`). I saw no harm in it, because the saver's own values win. No finding was raised.

### Where save can fail or lose work

| Problem | Findings |
|---|---|
| Renumber shots, save twice: one shot's pictures overwrite another's (seen running, L3) | F-0014 |
| Remove an item from a numbered list, save twice: a different photo is destroyed | F-0092 |
| One missing or unreachable file stops the whole save | F-0091, F-0001, F-0007, F-0008, F-0095 |
| Removed media comes back after reopening | F-0093 |
| "Choose Project Folder" overwrites another project, or wipes unsaved work (second one seen running, L13) | F-0012, F-0013 |
| Closing throws work away when the save fails or there is no folder | F-0090 |
| Two saves at once can leave no project file and no backup (proven in the writer function; timing from the screen was read only) | F-0439 |
| Every autosave reads media bin files in full again | F-0444 |

Also seen running: one rough cut stored each clip three times on disk (L6).

## What lives outside project.json

A copy of the project folder is **not** a copy of all your work.

| Where | What is there | Travels with the project folder? |
|---|---|---|
| Project folder, `media/` and `exports/` | Pictures, clips, sound, exports | Yes |
| Project folder, beside `project.json` | Backup and compressed history of `project.json` (not of the media) | Yes |
| IndexedDB `ai-video-series` | Series, episodes, universe | No |
| IndexedDB `ai-video-script-generator` | Script Generator library, runs, settings | No |
| IndexedDB `ai-video-motion`, `ai-video-ads`, `ai-video-ad-presenters` | Motion films, ads, kept presenters | No |
| IndexedDB `ai-video-voice-lines` | Saved voice lines | No |
| `localStorage` | Settings, recent projects, assistant chats, the bulk queue made while no project is open (with a project open it is a file in the project folder), installed LUT plugins, custom endpoints and lenses, word rules, ScriptFlow draft, Music Video plan | No |
| App data folder | Keys (`secrets.json`), brand kits, voice history, publishing accounts, a copy of the word rules, deleted projects, proxy cache, logs | No |
| Memory only | Photo documents (F-0044) | Layers lost on close or when another project opens. A flat picture stays only if you save one |
| Not saved at all | Moodboard arrows (F-0038), an imported HDRI file (F-0373, one reader only) | Lost |
| Saved only as a web link | The 3D file of a prop made in Previs (F-0258, one reader only) | The prop becomes a plain box when the link expires |

**Facts.**
- Series, Script Generator, motion and ad data also get a copy on disk in the app data folder (`electron/store-copy.js`). I found no such copy for voice lines (`src/services/voiceLineStoreIdb.ts` is not wrapped).
- Some per-film work is kept in one shared slot: ScriptFlow (F-0338), Music Video (F-0232, one reader only), compositions of unsaved projects (F-0157, one reader only).
- About 135 non-test files use `localStorage`, with 33 fixed key names.
- When `localStorage` is full, the app deletes picture histories to make room, even when the new value can never fit (F-0048, F-0114).

## Data model and ids

| Thing | How it is identified | Note |
|---|---|---|
| Project | Its folder path | A moved folder leaves some set design files pointing at the old place (F-0358) |
| Shot | `shot` (a number, can change) and `shotId` (stable, optional) | `src/types.ts:1929-1932`; `src/services/shotIdentity.ts:122-125` adds a missing id |
| Character, place, product | `id` on the reference item | Shots point at them by name (`src/services/shotIdentity.ts:12-13`) |
| Media, clips | `id` | Shot file names still come from the shot number |
| Links from review, scene map, scene wall | Shot **number** | Rewritten after a renumber (`src/App.tsx:1252-1272`), but not everywhere (F-0066, F-0255, F-0312) |

**Inference.** The stable id already exists. The work left is to use it for file names and links.

## Keys

**Facts.**
- On the desktop, keys are encrypted with the operating system's store and kept in `secrets.json` (`electron/secret-store.js`).
- The page loads them into memory at start and sends them with its requests (`src/services/secretStorage.ts`). So the page can read them while the app runs. An opt-in "managed" mode gives the page a placeholder and adds the key in the main process (`electron/key-injection.js`).
- Some secrets are still plain text: the Azure speech key and custom voice server key (F-0466), the Hugging Face token (F-0223).
- A damaged key file is overwritten and other keys are lost (F-0464).
- Every `VITE_` value in `.env.local` is built into the app (F-0401, one reader only).

## IPC (page to main process)

**Facts.**
- `electron/preload.js` offers named functions; the main process has 242 handlers, 102 of them in `main.js` and the rest in about 40 modules.
- The bridge types are written by hand in two places and can drift (noted in [modules/SYS_ELECTRON.md](modules/SYS_ELECTRON.md)).

## MCP and agent tools

**Facts.**
- The server listens only on this computer and needs a token (`electron/studio-mcp-server.js`). Calls are passed to the page and run against the open project.
- Tools come from three lists, joined at `src/App.tsx:8628`: a list inside `App.tsx`, the project tools, and the tool modules.
- Only tool modules marked paid go through the one approval and spending-limit gate (`src/mcp/toolModules.ts:135-139`, `src/mcp/paidApproval.ts`). The project tools are wired without it (`src/App.tsx:8617`).
- **Seen running:** in a fresh session the project tools made a paid-type picture and clip request (to stand-ins) with no approval window (L14, F-0037).
- Related: F-0086, F-0045 (both partly right on second check), F-0399 (one reader only).

See [modules/MCP.md](modules/MCP.md).

## Plugins

**Facts.**
- A plugin is a pack read from GitHub or a manifest address (`src/services/pluginService.ts`). In practice the editor uses its LUT colour tables. DCTL and OpenFX files are labelled as not running in the editor.
- Plugin records, LUT tables included, are stored in `localStorage`, which is too small for this (F-0048).
- A separate OpenFX host exists in code (`electron/ofx/`), but it was not built in the test copy.

See [modules/PLUGINS.md](modules/PLUGINS.md).

## Structural causes

Each cause below is my inference. The findings are the evidence. The lists are examples, not complete.

| # | Cause | What it leads to | Examples | Proposal |
|---|---|---|---|---|
| 1 | Media files are named by shot number or list position | Silent overwrite of good pictures | F-0014, F-0092; also F-0446 (one reader only) | Name each file by a lasting id plus a fingerprint of its content. The shared copies of the pictures each shot was made from already work this way (`src/services/projectService.ts:576`). Other reference picture lists are still named by position (F-0092) |
| 2 | The shot number is also used as the shot's identity | Wrong shot changed; wrong order in exports | F-0066, F-0255, F-0267, F-0272, F-0312 | Link by `shotId`; use the number only for display |
| 3 | Live state holds temporary addresses, and saving must read them all | One bad address stops every save, or a saved link later dies | F-0001, F-0007, F-0008, F-0091, F-0095; F-0370 (dead link, not a failed save) | Copy every new asset into the project at once. A missing file is reported, never blocks the save |
| 4 | A long job does not remember which project started it | Results land in another film, or are lost | F-0009, F-0011, F-0139; also F-0146, F-0301, F-0481 (one reader only) | Every job carries the project and shot id, and checks them before writing |
| 5 | A page copies the data, waits for AI, then writes the old copy back | Your edits made meanwhile disappear | F-0172, F-0325, F-0371, F-0505 | Changes are small commands applied to the newest state |
| 6 | No rule for where work must be saved | Work not in the project, or shared between films | F-0038, F-0044, F-0157, F-0232, F-0338 | One list of saved parts that every page must register with, and a test for it |
| 7 | `localStorage` is used as a database | Full storage deletes other data or hides a failed save | F-0048, F-0114 | Keep only small settings there; move large data to files or IndexedDB |
| 8 | Several writers, no queue for one project folder | Lost project file; one project written over another | F-0012, F-0439 | One write queue per folder in the main process, and refuse to overwrite a different project |
| 9 | One very large `App.tsx` | State, saving, project switching and tools are tangled; the same rule is repeated or missed | F-0012, F-0013, F-0037, F-0090 all live there | Move the project store and project lifecycle out, one part at a time |
| 10 | Three tool lists with different safety wiring | Some paid actions skip approval and limits | F-0037, F-0086, F-0045 | One registry. Each tool declares "paid" and "deletes". One gate for all |

## Proposed target data flow

This is a proposal. It keeps Electron, React and the project folder. It does not ask for a rewrite.

```mermaid
flowchart TB
  UI["Pages"] -->|commands| STORE
  AG["Outside agents"] --> REG["One tool registry and one paid gate"] -->|commands| STORE
  subgraph Page["Page"]
    STORE["Project store: one open project, ids, whole-project undo"]
    JOBS["Job runner: each job holds project id and shot id"]
    ASSET["Asset service: new media saved at once, named by id and content"]
  end
  UI --> JOBS
  JOBS --> PROV["AI providers"]
  PROV --> ASSET
  ASSET -->|path only| STORE
  JOBS -->|result command, only if project matches| STORE
  STORE -->|changes| QUEUE
  subgraph Main["Main process"]
    QUEUE["One write queue per project folder"]
    CHECK["Missing files listed, save still completes"]
  end
  ASSET --> MEDIA["media/ files that are never overwritten"]
  QUEUE --> CHECK --> PF["project.json, backup, history"]
  STORE --> APPDATA["Shared libraries (series, styles): files in app data, with one export of everything"]
```

### A safe order to get there

1. **Stop the data loss first.** Lasting file names; do not fail the save on one file; queue the writes; fix "Choose Project Folder"; ask before closing with unsaved work.
2. **Close the money gap.** One paid gate for all three tool lists.
3. **Bind jobs to their project.**
4. **Save the missing work** (Photo, arrows, ScriptFlow, Music Video).
5. **Raise the file format to version 3** using the existing upgrade list, so links use `shotId`. Do not rename or delete old media files; keep reading the old paths, and let new saves use the new names. The conversion step itself must be built before any link or store is moved ([report 05](05_Overlaps_and_merge_plan.md) puts it first).
6. **Then split `App.tsx`,** one area per change, with tests first.

When a saved field of Project work is added or changed, the repository rule also asks what the Script Generator does with it (`CLAUDE.md`, `src/scriptgen/fieldGuide.ts`).

## What to keep

- The careful project write: temporary file, parse check, backup, compressed history, restore.
- Read-only opening of newer files, and keeping unknown keys.
- Relative paths inside the project folder, and checks against leaving it.
- Media cleanup that only moves files, and relinking of missing files.
- The sandboxed window and the sender check on every request.
- Encrypted keys, and the move of old plain copies into the encrypted store.
- The tool module design: each tool declares its cost and whether it deletes, with one place for the gate and error handling. Extend it to all tools.
- The paid approval window that an agent cannot answer.
- The stable `shotId` and out-of-date tracking.
- The content-named shared copies of the pictures shots were made from.
- The disk copy of browser databases.
- The tests that keep guides, version, design tokens and generator fields in step.

## Limits of this report

- I read the main save, schema, key store, IPC guard, tool wiring and plugin code myself. Much of the rest comes from the page reports and findings.
- The target design has not been built or tried.
- I did not measure how large the move to a project store would be.
