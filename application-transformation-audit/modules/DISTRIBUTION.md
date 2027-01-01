# Module Audit: `DISTRIBUTION` — Cross-Project Publishing Queue & YouTube Upload

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Partially implemented (`F-024`) / Missing (`F-025`) · EXPAND / ADD · P1–P3**

## 1. Current purpose
Cross-project delivery calendar/queue showing every chosen publishing platform, schedule time, readiness, conflict, and delivery freshness across recent projects, plus desktop-only private YouTube upload (`src/workspaces/DistributionWorkspace.tsx:1-157`, `src/publishing/*` `5` files, `src/services/distributionQueue.ts:1-64`, `electron/youtube-upload.js:1-409`).

## 2. Current architecture
- `DistributionWorkspace.tsx` (`157L`): read-only table built from active `currentProject` in memory + sequential disk reads of `otherPaths` (`recentProjects` filtered & `.slice(0, 50)`, `L46-65`), embedding `YouTubeUploadPanel.tsx` (`156L`).
- Pure queue builder (`src/services/distributionQueue.ts`, `64L`): `queueFromProjects` (`L13-37`), `summarize`, `conflictKeys`, `readProjectStory`.
- YouTube uploader: `YouTubeUploadPanel.tsx` (`156L`), `youtubeDraft.ts`, `youtubeStore.ts`, `youtubeTypes.ts`, backed by `electron/youtube-upload.js` (`409L`) with native confirmation dialog and forced `private` visibility.

## 3. Existing functionality
- Summary chips (`total`, `ready to export`, `exported`, `uploaded`, `overdue`, `not ready`; `L87-94`).
- Conflict detection (two items sharing platform + minute; `L76, L118`).
- Staleness indicators (`Last export failed`, `Changed since the last export`, `Changed since it was uploaded`; `distributionQueue.ts:31`).
- YouTube private resumable upload with progress bar, Stop/Resume, thumbnail picker, `madeForKids` / `syntheticMedia` compliance disclosures, and direct link to YouTube Studio (`YouTubeUploadPanel.tsx:26-152`).

## 4. Implementation status
- **Partially implemented** — `F-024` (*Cross-Project Distribution & YouTube Upload*, **EXPAND**, **P1**, target: *Publishing & Delivery Hub*).
- **Missing** — `F-025` (*Direct Multi-Platform Social Publishing*, **ADD**, **P3**, target: *Publishing & Delivery Hub*; tracked in `L-24` / `future-improvements/51-social-media-publishing.md`).

## 5. User workflows
- Open `Distribution` → review scheduled/overdue items across recent projects → click `Open project` to adjust/export in `ProjectHub/Marketing`.
- Sign in to YouTube (desktop app with user-supplied Google client ID) → pick rendered MP4, title, description, tags, disclosures, optional thumbnail → confirm native dialog → upload as **private** → publish manually in YouTube Studio.

## 6. Technical dependencies
- `publishPlan.ts`, `publishRevision.ts`, `socialPlatforms.ts`, `publishAccounts.ts`, `electron/youtube-upload.js`, `window.electron.project.readProjectFile`, `window.electron.publishFiles`, `window.electron.publishAccounts`.

## 7. Data dependencies
- Reads `recentProjects` (capped at **8** upstream in `App.tsx:3358,3399` despite `.slice(0, 50)` at `DistributionWorkspace.tsx:48`).
- Reads `project.json` for `storyBible.publishPlan`, `publishDetails`, `title` across other project folders.
- Stores YouTube upload state/drafts in `youtubeStore` (synced with Electron main).

## 8. Integration points
- Mounted in `App.tsx:9996-10002` (`currentProject={projectPath !== undefined ? ... : null}` — always truthy wrapper when `projectPath === null`, safely checked downstream at `L73`).
- Shares `YouTubeUploadPanel` with `ProjectHub/MarketingPhase` (`PublishPanel`).
- Links back to `PROJECT` via `onOpenProject(item.projectPath)`.
- MCP prefix: `publish_`.

## 9. Existing limitations
- **Upstream 8-project cap:** `DistributionWorkspace.tsx:48` asks for `.slice(0, 50)`, but `App.tsx:3358,3399` caps `recentProjects` at 8, hiding project #9+ from the publishing calendar!
- **Sequential disk reads (`DistributionWorkspace.tsx:58-62`):** `for (const project of otherPaths) await readProjectStory(...)` reads one `project.json` at a time instead of `Promise.allSettled` — slow when expanded to 50 projects.
- **Frozen overdue clock (`L43`):** `const [now] = useState(() => new Date())` never ticks; items passing their scheduled deadline while the page stays open never flip to `overdue`.
- **Unbatched `setStoryBible` loop (`YouTubeUploadPanel.tsx:86-90`):** `for (const upload of mine) ... setStoryBible(...)` fires separate state updates per finished upload inside `useEffect` (should batch once and avoid comparing reference inequality repeatedly).
- **No direct social connectors (`F-025`):** TikTok, Instagram, LinkedIn, and X require manual export/upload + manual marking.
- **Desktop-only upload:** web builds show unavailable placeholder (`YouTubeUploadPanel.tsx:98`).

## 10. Missing functionality
- Direct opt-in connectors for TikTok, Instagram, LinkedIn, and X (`F-025`) with scheduling, metadata validation, and dry-run preview.
- Distinction in queue table between **manual mark**, **private upload receipt**, and **approved public release** (`X02`).
- Inline filter/search by platform, state, or date window, plus calendar/week view.
- Automatic retry/refresh button for unreadable `failed` project folders (`L99-101`).

## 11. UI/UX problems
- When `currentProject` is `null` (`projectPath === null`), `YouTubeUploadPanel` receives `projectPath=""` (`L151`) and binds a detached draft rather than clearly asking the user to pick or open a project (or labeling it as standalone upload).
- `YouTubeUploadPanel` tags input mixes `tagsText` local buffer with `draft.tags` (`L72, L125`).
- Large flat table offers no sorting, platform filter chips, or overdue highlight badge color token (uses plain bold `text-fg`, `L122`).

## 12. Performance concerns
- Sequential `for...await readProjectStory` (`L58-62`) over full `project.json` files (which can include megabytes of inline base64 images!) blocks UI completion linearly — parsing full JSON just to read `storyBible.publishPlan`.
- Expanding to 50 projects without bounded concurrency (`Promise.allSettled` + lightweight summary cache) will noticeably spike renderer memory.

## 13. Security concerns
- Good baseline: YouTube uploads force `private` visibility (`YouTubeUploadPanel.tsx:104, 136`), require native main-process confirmation, and require user-provided OAuth credentials via `publishAccounts`.
- `L124` opens `uploadOfProject(...)!.url` in external link (`target="_blank"`, guarded by Electron `navigation-guard.js`); validate URL origin is `https://(www.|studio.)youtube.com/` before rendering anchor `href`.

## 14. Reliability concerns
- Frozen `now` (`L43`) yields stale `overdue` counts on long-running sessions.
- `readProjectStory` (`distributionQueue.ts:52-63`) swallows all parse/IO errors returning `null`, hiding whether a folder was deleted, corrupted, or permission-denied.
- `YouTubeUploadPanel.tsx:86-90` compares `recordUpload(...) !== storyBible?.publishPlan` inside `useEffect` per upload; with multiple completed uploads it triggers redundant renders/saves.

## 15. Architectural weaknesses
- `DistributionWorkspace` reads raw `project.json` files directly from renderer instead of querying a cached `ProjectIndexService` summary.
- `YouTubeUploadPanel` couples OAuth status checks, form state, project mutation (`setStoryBible`), and global upload list inside one component.

## 16. Duplicate or overlapping functionality
- `YouTubeUploadPanel` is shared, while project-level publishing status lives inside `PublishPanel` (`MarketingPhase`) and `ExportWorkspace` tracks separate delivery jobs.

## 17. Opportunities for consolidation
- Read publishing summaries from expanded `ProjectIndexService` (`F-007`) so `Distribution` never parses full multi-MB `project.json` blobs.
- Unify `Export` delivery manifests (`X02`) with `Distribution` upload receipts so every release links back to its exact frozen timeline revision.

## 18. Opportunities for AI automation
- Platform-specific title/description/caption/hashtag adaptation with character-limit validation and banned-word checks from `BrandKit`.
- Optimal posting-window suggestions avoiding cross-project self-cannibalization conflicts.

## 19. Opportunities for professional improvement
- Dynamic 60s clock ticker for live `overdue` transitions (`useNow`).
- Calendar/timeline board view alongside queue table, filter chips by platform/state, CSV/iCal schedule export.
- Clear status pills: `Manual mark`, `Private draft uploaded`, `Public release verified`.

## 20. Proposed future architecture
`PublishingHub` powered by `ProjectIndexService` publishing summaries (parallel bounded reads, zero full-JSON parsing) + frozen `DeliveryManifest` (`X02`) + pluggable `SocialConnector` interface backed by OS-keychain `OAuthVault` (YouTube first, opt-in TikTok/Instagram/LinkedIn/X later).

## 21. Recommended new features
- Opt-in TikTok, Instagram, LinkedIn, and X connectors with dry-run preview & metadata validator (`F-025`).
- Calendar/week view + platform/state filters + CSV/ICS export.
- Delivery receipt verification badge showing exact exported revision hash vs uploaded file hash.

## 22. Detailed implementation requirements
- **(`PKG-18`, `F-024`):**
  1. Consume expanded `>=50` `ProjectIndex` (`App.tsx:3358,3399`).
  2. Replace sequential loop (`DistributionWorkspace.tsx:58-62`) with bounded parallel `Promise.allSettled` (or summary IPC).
  3. Add 60s interval timer updating `now` (`L43`) so `overdue` updates live while open.
  4. Batch completed YouTube upload plan updates into a single `setStoryBible` call (`YouTubeUploadPanel.tsx:86-90`).
  5. Distinguish `manual mark`, `private upload receipt`, and `public release` states clearly (`X02`).
  6. Surface read error reason per missing/unreadable project with a Retry button.
  7. Fix `App.tsx:9998` `currentProject={projectPath ? ... : null}` check.
- **(`F-025`, Wave 7):** Add opt-in `SocialConnector` adapters behind `OAuthVault` with mandatory dry-run preview and native user confirmation.

## 23. Migration and compatibility considerations
- Keep `storyBible.publishPlan` and `publishDetails` schemas backwards-compatible; label legacy manual marks without receipt metadata honestly as `"Manually marked"`.
- Keep YouTube private-only default unchanged unless user explicitly opts into another privacy mode after confirmation.

## 24. Testing requirements
- Unit tests: `distributionQueue` with 60 projects; fake-timer test proving open queue flips to `overdue` when crossing scheduled timestamp; batched `setStoryBible` when 3 uploads complete; origin validation on YouTube anchor URLs.
- Integration: read 15 projects with 2 missing/corrupt folders (verify `Promise.allSettled` shows the 13 readable + lists 2 failures).

## 25. Acceptance criteria
- Sees `>8` projects (up to `>=50`) via expanded Project Index.
- Reads sibling projects in parallel via `Promise.allSettled` (no sequential blocking).
- `YouTubeUploadPanel` batches `setStoryBible` updates into one transition.
- Open queue transitions items to `overdue` dynamically as time passes.
- Table distinguishes private upload receipt, manual mark, and approved public release.

## 26. Implementation priority
- **P1 (Effort: M)** for `F-024` (`PKG-18` / `X02`); **P3 (Effort: L)** for `F-025` multi-platform social connectors (`PKG-24`, Wave 7).
