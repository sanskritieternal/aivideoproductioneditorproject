# Speed, security, privacy and testing

Code version 4.0.20, commit 9dfbd074, frozen copy.

How to read this:

- **Fact** = read in the code (file:line or finding id), measured by the lead auditor, or seen running (L1 to L14).
- **Inference** = my own judgement. **Proposal** = what I suggest.
- "1 reader" = the finding had no second check. "Confirmed" = a second check agreed.
- Nothing was checked with a real provider key. No penetration test was done. No installer was built or installed.
- Full finding text: [data/backlog.json](data/backlog.json).

## Short answer

| Area | State (inference) |
|---|---|
| Speed with a big film | Screens and typing are fine. Saving is slow. |
| Desktop security base | Good. No finding in the security category is rated P0 or P1. The agent approval gap (F-0037, P1) is counted under money. |
| Keys | Mostly encrypted. A few gaps. |
| Money guards against agents | Weak. Fix before you let an agent work alone. |
| Safety of child characters | One confirmed fault. Fix first. |
| Tests | Very many, but the P0 faults got past them. |
| Release | Works by hand. Unsigned, on purpose. |

## 1. Speed

### Measured (facts)

A test film with 500 shots with pictures and 40 characters (seen running, L12). One PC, one test.

| Action | Time |
|---|---|
| Open Storyboard | 1.35 s |
| Open Filming | 0.89 s |
| Open Concept | 0.40 s |
| Open Script | 0.17 s |
| One typed key | 16 to 24 ms |
| Save | 5.9 s |
| Save again, nothing changed | 4.4 s |

`project.json` was 0.35 MB. The page held 2,127 elements.

### Size of the build (facts)

| Part | Size |
|---|---|
| Whole `dist` folder | 159 MB |
| Speech/depth engine file (onnx wasm) | 28.7 MB |
| Main app chunk | 4.25 MB |
| Guide pages chunk | 2.9 MB |
| 3D library (three) | 2.85 MB |
| ProjectHub chunk | 1.1 MB |

`src/App.tsx` is 11,070 lines with 93 `useEffect` calls. The app registers 913 agent tools. Their descriptions total 619,294 characters.

Inference: a desktop app loads from disk, so these sizes matter less than on a website. The guide chunk and the main chunk are the first places to look if start-up feels slow. Start-up time was not measured in this audit. The large tool list is likely to use much of an agent's reading space.

### Hot spots (from findings)

| What you would notice | Finding | Checked |
|---|---|---|
| Every autosave reads each media bin file again | F-0444 | confirmed |
| The disk fills with large effect renders that are never deleted | F-0195 | confirmed |
| Undo has to render again | F-0180 | confirmed |
| Bulk queue page keeps the processor busy | F-0141 | confirmed |
| Window freezes on heavy compositing filters | F-0160 | 1 reader |
| Knowledge graph never stops redrawing | F-0246 | 1 reader |
| Project file grows large: uploads in Nodes, grade tables per clip, scene map frames | F-0233, F-0253, F-0592 | 1 reader |
| Import of a file above about 400 MB fails with the default setting | F-0036 | confirmed |
| Export with effects can hang for ever | F-0032 | confirmed |

Inference: F-0444 probably explains part of the 4.4 s save with no change. This was not measured. The test film may not match it, so time it again after a fix.

## 2. Security of the desktop app

### What is in place (facts)

| Guard | Where |
|---|---|
| Sandboxed window, isolated from Node, web security on | `electron/main.js:165-168` |
| Only microphone and clipboard write are allowed | `electron/main.js:283-288` |
| Outside links open in the system browser, not in the app | `electron/main.js:370-382` |
| Internal calls (IPC) are accepted only from the app's own main frame | `electron/ipc-sender-guard.js:4` |
| Page security policy: scripts only from the app itself | `studio.html:5` |
| Paths with links or `..` cannot leave an approved folder | [SYS_SECURITY](modules/SYS_SECURITY.md) |
| A new provider address or program needs a system dialog | `electron/main.js:1311-1334`, `1408-1459` |
| Agent server listens on this PC only, needs a token, refuses web browsers | `electron/studio-mcp-server.js:461-536`, `:604` |

There are 242 `ipcMain.handle` calls. I did not check each handler one by one.

The agent server starts together with the app (`electron/main.js:1467`). Its token is written to a file in your home folder (`electron/studio-mcp-server.js:595`). Inference: any program running under your Windows login can probably read that file and drive the editor.

The page policy allows pictures and video from any `https` address. It also allows a few fixed places to connect (this PC, Hugging Face) and one framed site (World Labs).

### Gaps

| Gap | Finding | Level | Checked |
|---|---|---|---|
| An agent can point the green-screen tool at any folder and run its Python code, with no approval | F-0152 | P2 | 1 reader |
| Loading library pages moves the agent's approved folder to another project | F-0465 | P2 | confirmed |
| Claude, Codex and Gemini sign-in files are not blocked from the app's file reading | F-0687 | P3 | 1 reader |
| Some internet names are treated as local network addresses | F-0686 | P3 | confirmed |
| Plugin colour files are not checked against their listed fingerprint at install | F-0565 | P3 | confirmed |
| A name with a line break can become a command in the exported Blender script | F-0612 | P3 | 1 reader |
| The OpenFX bridge lets the window choose which program runs (only matters on a hand-built Mac version) | F-0672 | P3 | 1 reader |

Inference: F-0152 is the most serious of these. It can run code. Treat it as urgent even with one reader, and check it first.

### Agents and money

This is a permission problem as much as a cost problem.

- An agent started paid picture and video tools with no approval box (seen running, L14, stand-in provider; F-0037, confirmed).
- Photo tools do the same (F-0045, partly right).
- The assistant can approve its own paid step (F-0399, 1 reader).
- The money limit does not count agent-started tools (F-0086, partly right) and counts nothing without a typed price (F-0010, confirmed).

See [SYS_COST](modules/SYS_COST.md) and [MCP](modules/MCP.md).

## 3. Keys

| Fact | Finding / place | Checked |
|---|---|---|
| Keys are stored encrypted by Windows in the desktop app | [SYS_SECURITY](modules/SYS_SECURITY.md) | read |
| A damaged or briefly unreadable key file is overwritten, and the other keys are lost | F-0464 | confirmed |
| Azure speech key and custom voice server key are plain text | F-0466 | confirmed |
| Hugging Face token is plain text | F-0223 | confirmed |
| "Keep keys out of the page" exists but is off unless you switch it on | `electron/key-injection.js:90` | read |
| Every `VITE_` value in `.env.local`, keys included, is built into the app. `npm run electron:build` first stops if a `VITE_` name containing KEY, TOKEN, SECRET or PASSWORD is filled in (the public Supabase key is allowed). A plain `npm run build` does not check | F-0401; `scripts/check-release-env.mjs` | 1 reader; the guard was read |
| The documentation chat key would be built into the public website | F-0425 | 1 reader |

Inference: with the default setting the page can read your provider keys. So any harmful script that got into the page could read them too. No such way in was found.

F-0401 says nothing in the desktop build checks for this. That is only true when the build does not go through `electron:build`.

Proposal: build anything you share with `npm run electron:build`, or run `node scripts/check-release-env.mjs` first. Do not send `.env.local` to anyone.

## 4. Network and privacy

Facts:

- A search of `src`, `electron` and `package.json` for common crash-report, usage-tracking and auto-update libraries found none. This is a search by name, not a traffic capture.
- Provider requests go through a local bridge that limits the hosts and drops keys on redirects to another site ([SYS_ELECTRON](modules/SYS_ELECTRON.md)).
- 3D and depth download a 99 MB model from Hugging Face. You approved this.
- A document packed into the app holds another person's contact details and old claims (F-0640, 1 reader). Remove it.
- The public website's privacy page does not name the services it uses (F-0666, 1 reader).

Inference: your scripts and pictures leave the PC when you use an online provider, an online assistant or an outside agent. The free Microsoft voices are also an online service, so the spoken text goes out. With local models and local voices the content should stay on the PC. No live traffic was watched.

## 5. Safety of what you make

### Child characters

**Fact (F-0084, confirmed, tested on the real function).** If a child's age is given only in the Age field, the app can ask for that child to be drawn in underwear or swimwear. The check for "is this a child" reads words in the description and ignores the Age field (`src/workspaces/project-hub/referencePrompts.ts:123`). This happens with the picture mode on Auto.

Limits of the fault (from the finding): words such as boy, girl, child or teen in the description do trigger the child rule. A prompt first written by AI that uses such a word also triggers it.

**Fact (your decision, 2026-12-23).** The "child safety" message shown after a provider refusal stays. It is only a message and blocks nothing. The plan also says pictures are not checked and the app adds no block of its own (`future-improvements/105-word-rules-per-model.md`).

**Inference.** This is the most important single fix in this report. It can produce unsuitable pictures of a child without you asking for that. A provider may also block your account. It is rated P1; I would treat it as top priority.

**Proposal.**

1. Read the Age field first.
2. When the age is unknown or unclear, always use the clothed outfit mode. Use the plain base layer only for a character clearly marked as an adult.
3. Apply the same rule on every route: single button, Generate All, batches and agent. See F-0407 (partly right): these routes build prompts differently.
4. Add tests with Hindi and English cases.

Related: similar names can attach the wrong character's picture to a shot (F-0083, confirmed). Fix it in the same pass.

### Your files

Loss of your own work is the largest risk found. It is covered by the P0 and P1 findings and [SYS_PROJECT_SAVE](modules/SYS_PROJECT_SAVE.md). Examples seen running: L3, L5, L13.

## 6. Hosted web portal (lower priority)

I assume it is not in active use. You have not said otherwise. See [SYS_HOSTED](modules/SYS_HOSTED.md).

Do not open it to paying users before these are checked. All are 1 reader:

- The daily spend cap trusts what the browser says a call costs (F-0655).
- Checkout can grant a different plan from the price paid (F-0656).
- A team owner or admin could change their own credit balance (F-0662).
- Payments can be lost or not added (F-0657, F-0658, F-0659).
- The embed accepts any host site (F-0647, [SYS_EMBED_SDK](modules/SYS_EMBED_SDK.md)).

## 7. Tests

### Results (facts)

| Item | Result |
|---|---|
| Tests run | 7,910 in about 983 files |
| Passed | 7,904 |
| Failed | 1: a speed limit in `src/services/voiceTiming.test.ts:398` (3,423 ms against 3,000 ms under load). Alone it passed 35 of 35 twice. |
| Skipped | 5 (OFX host not built, a file permission, a real-ffmpeg filter, a Python answer, a missing Python package) |
| Type check | passes. Strict mode is off. |
| Web build | passes |
| Slowest of 4 parallel test groups | 896 s |

### Gaps

| Gap | Where | Checked |
|---|---|---|
| Main save paths | F-0473 | 1 reader |
| Images page | F-0474 | 1 reader |
| Concept and script steps | F-0475 | 1 reader |
| Nodes run, stop and resume | F-0240 | 1 reader |
| AI answers put on a film that already has choices | F-0696 | 1 reader |
| Some tests only look for button names in the source text | F-0699 | partly right |
| Python audio tests are never run | F-0692 | 1 reader |
| Old check scripts fail on correct code | F-0691, F-0695 | 1 reader |
| Some test scripts touch your everyday editor or its connection file | F-0693, F-0694 | 1 reader |
| The screen audit counts a page that never opened as clean | `scripts/audit-ui-pages.mjs:366` | read |

The screen audit matters. In this audit, 68 of 232 whole-page captures were taken too early and had to be repeated.

Inference: the tests are strong on small rules (the script checker has 836 planted faults). They are weak on whole journeys: save twice, leave a page during a paid run, close the window. Most serious faults live there.

Proposal: add a few journey tests on a throw-away profile:

1. Insert a shot, save twice, reopen, compare every picture.
2. Set a money limit, let an agent call a paid tool, expect a stop.
3. Start a run, leave the page, come back.
4. Choose a project folder on a never-saved and on an occupied folder.

Do not run the check scripts named above against your everyday editor until they are fixed.

## 8. Release and packaging

| Fact | Detail |
|---|---|
| Builds are made by hand on your PC | `RELEASE_PROCESS.md` |
| Windows installer is unsigned | Your decision (2026-12-06). Windows will warn. |
| Automatic installer workflow is documented as switched off and likely to fail on fonts | F-0621, 1 reader |
| Audio Mastering cannot work in the installed app | F-0378, confirmed |
| Build guide is out of date | F-0623, 1 reader |
| A Windows command can empty a type file | F-0624, 1 reader |

A guard stops `electron:build` when a secret-looking `VITE_` value is set (`scripts/check-release-env.mjs`). A plain `npm run build` followed by packaging by hand skips it ([SYS_BUILD](modules/SYS_BUILD.md)).

Proposals: add one test that checks every file the app calls at run time is in the package. Run the secret check in every packaging route, not only `electron:build`. Keep one short Windows release checklist.

## 9. Actions, in order

All of these are proposals.

| # | Action | Findings | Size (my guess) |
|---|---|---|---|
| 1 | Fix the child age rule and add tests | F-0084, F-0083 | small |
| 2 | Fix the save and project folder faults, with journey tests | see [SYS_PROJECT_SAVE](modules/SYS_PROJECT_SAVE.md) | large |
| 3 | Send every paid agent tool through one approval and limit check; count with the app's price list | F-0037, F-0045, F-0086, F-0087, F-0010, F-0399 | medium |
| 4 | Ask with a system dialog before running code from a chosen folder | F-0152 | small |
| 5 | Keep a damaged key file; encrypt the three plain keys | F-0464, F-0466, F-0223 | small |
| 6 | Keep the agent's folder fixed to the open project; block agent sign-in folders | F-0465, F-0687 | small |
| 7 | Speed up saving: do not re-read unchanged files | F-0444 | medium |
| 8 | Delete old effect renders safely; fix the export hang and large import | F-0195, F-0180, F-0032, F-0036 | medium |
| 9 | Repair the screen audit and old scripts; isolate test launches | F-0692 to F-0695 | small |
| 10 | Run the secret check on every packaging route and stop bundling unused `VITE_` values; remove the packed document with personal details | F-0401, F-0640 | small |
| 11 | Portal: fix money and access faults only if you decide to use it | F-0655 to F-0662 | medium |

## Not checked

- Real providers and real keys.
- A built or installed Windows package.
- Network traffic while the app runs.
- Start-up time, memory use and long sessions.
- Each of the 242 internal calls.
- Known faults in third-party libraries (no dependency scan was run).
