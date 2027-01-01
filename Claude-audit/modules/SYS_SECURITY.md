# SYS_SECURITY

## What it is for

Cleans SVG files before they are saved.

Limit where agents work and record what they were allowed to do.

Request bridge for https providers and injection of kept-out keys.

Moves keys and cloud tokens into the desktop app's encrypted store.

Protects keys and private files: encrypted key store, sensitive path refusal, IPC sender and navigation guards, approved hosts and programs.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_SECURITY-01 | Automatic cleaning of a converted SVG | Fully implemented | KEEP | Only known safe tags and attributes stay, with a 5 MB limit. | src/services/svgSanitize.ts:67, src/services/convertToSvg.ts:127 |
| FT-SYS_SECURITY-02 | Approved folders: open project, agent workspace, folders added by the user | Broken | IMPROVE | The path checks are good, but the 'open project' folder is changed by background loads. | electron/agent-safety.js, electron/local-agents.js:63-73, src/hooks/useLibraryAssets.ts:231 |
| FT-SYS_SECURITY-03 | Ask or allow permission policy per session and activity log with export | Fully implemented | KEEP | Default is ask, allow needs a danger confirmation, decisions are logged. | src/components/AgentSafetyPanel.tsx, electron/local-agents.js:240-300 |
| FT-SYS_SECURITY-04 | Send provider requests only to allowed or user-approved hosts | Fully implemented | KEEP | Token protected, checks public DNS and strips keys on cross-site redirects. | electron/secure-network-proxy.js |
| FT-SYS_SECURITY-05 | Add the real key in the main process | Fully implemented | KEEP | Each secret is tied to its own provider hosts. | electron/key-injection.js |
| FT-SYS_SECURITY-06 | Keys encrypted on disk, with migration of old plain copies | Partially implemented | IMPROVE | Azure and voice server keys are not on the list. | src/services/secretStorage.ts:29 |
| FT-SYS_SECURITY-07 | Store API keys encrypted with Windows | Partially implemented | IMPROVE | Encryption works, but a damaged or unreadable file is silently replaced with only the next key. | electron/secret-store.js:29-44 |
| FT-SYS_SECURITY-08 | Optional managed keys that stay out of the page | Unable to verify | INVESTIGATE | key-injection.js and the network bridge are outside this reading list. | electron/main.js:462-490 |
| FT-SYS_SECURITY-09 | Approve new API hosts and programs through native dialogs | Fully implemented | KEEP | The page cannot approve for itself. | electron/main.js:1311-1334,1408-1459 |
| FT-SYS_SECURITY-10 | Refuse reading credential folders through file channels | Partially implemented | IMPROVE | Sign-in files of Claude, Codex and Gemini command-line tools are not refused. | electron/sensitive-paths.js:10-17 |
| FT-SYS_SECURITY-11 | Open only safe https links in the system browser | Fully implemented | KEEP | Read and tested. | electron/navigation-guard.js, electron/main.js:370-382 |

## How data moves

- SVG text goes in; clean text or a plain reason comes out.
- Folder list in userData/agent-roots.json; log in userData/logs/agent-activity.jsonl.
- Page request to a loopback proxy with a token, then to the provider.
- localStorage calls for secret names are redirected to the main process store.
- Keys go from the page to secrets.json (ciphertext) and back to the page at start, unless managed mode is on. File reads and writes by path are filtered in the main process.

## Works well, keep

- It works from a list of what is allowed, not of what is forbidden
- Links and .. cannot lead out of a folder
- Drive roots and home cannot be approved
- New hosts need a native dialog
- A failed migration keeps the old copy.
- Other callers did not need to change.
- IPC sender guard applied to all handlers, including module ones.
- Native dialogs for risky approvals.
- Traversal check on project-relative paths.

## Missing

- The permission card shows only a title, not the full command or file
- Kept-out key cover for OpenAI, Anthropic, OpenRouter and DeepSeek keys
- A warning on screen when the computer has no credential store and keys stay plain.
- A keep-aside copy of a damaged key file.

## Improvements, best first

- None found
- Set the project root from a dedicated 'project opened' call
- Narrow the fc and fd test
- Review the broad .amazonaws.com and .cloudfront.net allow entries
- Add the two names and a test over all key slots.
- Add .claude, .codex, .gemini and .config/claude to the refused folders.
- Do not overwrite an unreadable secrets.json; rename it aside and warn.

## Tests

- svgSanitize.test.ts covers scripts, links and size.
- agent-safety tests are thorough; who sets the project root is not tested.
- Named tests cover the proxy and key injection.
- secretStorage has tests; none lists every key the app saves.
- Store, path rules and guards have unit tests; the damaged-file test asserts the overwrite.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0464 | P2 | A damaged or briefly unreadable key file is overwritten, losing all other saved keys | confirmed | electron/secret-store.js:29 |
| F-0465 | P2 | Opening pages with a media library moves the agent's working and approved folder to another project | confirmed | src/hooks/useLibraryAssets.ts:231 |
| F-0466 | P2 | Azure speech key and custom voice server key are saved as plain text | confirmed | src/services/secretStorage.ts:29 |
| F-0685 | P3 | Key setup guide says keys are kept only in localStorage; the desktop app keeps them in the encrypted OS store | confirmed | docs/BYOK_PROVIDER_SETUP.md:17 |
| F-0686 | P3 | The local bridge treats any domain starting with 'fc' or 'fd' as a local address | confirmed | electron/local-ai-utils.js:31 |
| F-0687 | P3 | Command-line agent sign-in files are not refused by the file-read channels | one reader only | electron/sensitive-paths.js:10 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
