# 51. Social media publishing

Written 2026-12-07. Updated 2026-12-07 for two parts (A and B). Tracker: APP-467.

**Status (2026-12-07):** Phases 1, 2A and 2B are built on branch `feat/social-publishing` (worktree `F:\ai-video-production-editor-social`), committed, not pushed, not packaged. Phase 3 (direct posting) and Phase 4 are not built (L-24). Checked: unit tests, the typecheck, the production build, and the browser checks in `scripts/verify-social-publishing-ui.mjs` (44 checks in four layouts, with the desktop file calls stubbed). Not checked: a real export to a real disk, or a real video in the packaged app. Platform facts below are from memory and must be checked against each platform's current docs before any of them is built. 2026-12-20 check: confirmed merged into origin/main (commit d096c910, APP-467, ancestor of HEAD); the wording above calling it an unpushed worktree branch is stale.

**Changes from this plan while building:**
- Marking an upload is done in the project's Publishing step, not on the Distribution page. The Distribution page only reads, so it never writes a project file that may be open.
- The video's length and shape come from the existing ffmpeg probe (`analysisTools.probeVideo`). Without the desktop app they are not read, and the checklist says so.
- The export writes into `Export/<platform>` inside the project. Nothing is sent anywhere.
- Project file calls go through `window.electron.project` (as the rest of the app does); the video picker and copy are `window.electron.publishFiles` (`electron/publish-files.js`).

## What was asked

Publish content to social media accounts from the editor. The owner answered the planning questions like this:

- **Platforms:** all of the following were named. YouTube, TikTok, Instagram (Reels), and Facebook Pages + LinkedIn were ticked from the list. The rest came in as free text: X (Twitter), Threads (read from "thread"; check), Pinterest, Snapchat, Telegram, WhatsApp, WeChat, Bilibili, Vimeo, Dailymotion, Rumble.
- **Posting mode:** export package first. The app prepares what is needed and the owner uploads by hand. No platform accounts or sign-in in this step.
- **Location:** both. Part A extends the project's Publishing step. Part B adds a new sidebar page, **Distribution**, that works across all projects.
- **First deliverable:** this written plan only. No code until the owner approves the next step.

## Where things are today

- The project workspace (the Project Hub) has phases in [src/workspaces/project-hub/phases.ts](../src/workspaces/project-hub/phases.ts). The two that matter here:
  - **Marketing** (`marketing`): the editor for the publish details ([src/components/PublishPanel.tsx](../src/components/PublishPanel.tsx)): titles, description, tags, hashtags, pinned comment, chapter times.
  - **Publishing** (`publishing`): a read-only view of the same details, with "Copy all" and the project's extra documents ([src/components/PublishingView.tsx](../src/components/PublishingView.tsx)).
- The details are saved only inside the project and written to `Extras/`. They post nothing.
- Social captions are already made as text files in `Extras/`, for example `Instagram_caption.md` (see `docs/PRODUCTION_BIBLE_FORMAT.md`).
- [12 — YouTube upload details page](12-youtube-metadata-page.md) is the earlier idea this plan grows out of.
- No code calls a social platform. No OAuth, no tokens, no upload client exists.

## Platform feasibility (verify before building)

Direct posting depends on each platform's API and its review process. Export needs none of this, so every platform can have an export profile from the start.

| Platform | Direct posting route | Known hurdles (to verify) | Suggested order |
|---|---|---|---|
| YouTube | Data API v3, upload plus a scheduled publish time | Default daily quota covers only a few uploads; a quota increase may be needed | 1 |
| Vimeo | Upload API | Needs a paid plan for most uploads | 2 |
| Telegram | Bot API posts to a channel the bot runs | Bot must be an admin of the channel | 3 |
| Facebook Pages | Graph API page video upload | App review for page publishing | 4 |
| Instagram (Reels) | Graph API content publishing | Business or Creator account linked to a Page; app review; video must be reachable by URL | 5 |
| Threads | Threads API | App review; new API, rules may change | 5 |
| TikTok | Content Posting API | Unaudited apps can post only as private; audit needed for public posts | 6 |
| X (Twitter) | API v2 media upload and post | Write access needs a paid API tier; prices change | 7 |
| Pinterest | API v5 video pins | Production access needs app approval | 8 |
| Dailymotion | Upload API | Account approval; check current access | 9 |
| LinkedIn | Video posting API | Partner approval for most video use | 9 |
| Snapchat | No general public posting API found | Likely export only | export only |
| WhatsApp | Cloud API sends messages, does not post to a public feed or Status | Likely export only | export only |
| WeChat | Official Accounts publishing API | Limited to certified China-registered accounts | export only |
| Bilibili | No broad public upload API found | Likely export only | export only |
| Rumble | No public upload API found | Likely export only | export only |

Recommended first direct-post target, when the owner approves it: **YouTube**. It has an official API, a scheduled publish time, and the text fields already exist in the publish details.

## Part A — extend the Publishing step (per project)

What a project needs before it goes out, and the files for it.

- **Platform checklist.** For each platform the project is going to, show: video ready, caption ready, tags within the limit, thumbnail present, scheduled time set, AI label needed (yes or no). Each item links to the place where it is fixed (Marketing step, Export page, etc.).
- **Schedule per platform.** A date and time per chosen platform, saved with the project.
- **Export package.** A button per platform (or "all chosen") that writes a folder into the project's `Export/` area: the rendered video, a caption text file, tags and hashtags, the thumbnail, and a `readme.md` with the upload steps and the scheduled time. Nothing is sent anywhere.
- **Copy-out.** Keep the existing "Copy all" for the text.

Files: `PublishingView.tsx` (the checklist and export button), `PublishPanel.tsx` (schedule fields, which stay in Marketing so the text and its schedule are edited together), and `src/services/publishDetails.ts` (the export writer).

## Part B — Distribution sidebar page (across projects)

A new page in the sidebar, for everything that goes out, from every project.

- **Queue and calendar.** Every scheduled item from all projects, in date order, with its state: not ready, ready to export, exported, uploaded by hand, posted, failed.
- **Mark as uploaded.** The owner ticks an item when they have uploaded it by hand, so the queue stays true without any platform connection.
- **Overdue and conflicts.** Items past their time that are not marked done; two items on one platform at the same time.
- **Platform accounts (later).** A list of connected accounts and their status. Empty in the first build; filled when Phase 3 starts.
- **Profiles.** Reads the platform profiles from Phase 1 to show limits and rules.

Files: a new page component, an entry in [src/config/workspaceNav.ts](../src/config/workspaceNav.ts), a guide at `docs/pages/PAGE_DISTRIBUTION.md` in simple English, and an entry in [src/data/guideRegistry.ts](../src/data/guideRegistry.ts). The queue reads from each project's saved schedule; it does not store its own copy.

## Phases and order

**Phase 1 — platform profiles (data only).** One profile per platform: maximum length, aspect ratio, file size, caption and hashtag limits, and whether the platform wants an AI-content label. Kept as a config list, not hard-coded in components. No network call. Used by Part A and Part B.

**Phase 2A — Publishing step: checklist, schedule, export.** Part A above. Built first, because the queue needs packages and schedules to show.

**Phase 2B — Distribution page.** Part B above. Built after 2A. Shows what 2A saved; no direct posting.

**Phase 3 — direct post, one platform (YouTube).** Only after the owner approves it. Needs a Google Cloud project with the YouTube Data API, OAuth sign-in, and a live check on a test channel. Tokens stored outside project files (see Risks). Adds the first account to Part B.

**Phase 4 — more platforms.** One at a time, in the order above, each with its own approval step.

## Rules that apply (CLAUDE.md)

- Any new saved project field (for example a per-platform schedule) must be decided in `src/scriptgen/fieldGuide.ts` in the same change: `written`, `planned` or `skipped`.
- Part A changes the Publishing step, so update the guide for that page in the same change. Part B adds a page, so it needs `docs/pages/PAGE_DISTRIBUTION.md` (simple English) and a sidebar entry.
- Colours and buttons come from tokens and the shared button styles. Check each page in dark and light, at 1600 and 1024 wide.
- Each packaged build gets its own version and tag. Phase 1 and 2A are a minor version; 2B is its own; Phase 3 is its own release.

## Risks

- **Credentials.** OAuth tokens must not go into project files, `Extras/`, or the Script Generator output. Store them in the app's local user data, encrypted with the OS keychain if the framework allows. Decide with the owner (see O-40 in OWNER_TODO).
- **Two places, one truth.** The schedule lives with the project; the Distribution page only reads it. Otherwise the queue and the project drift apart.
- **Platform rules change.** Each profile needs a "last checked" date.
- **AI disclosure.** Some platforms require a label for AI-generated video. The export readme must say so.
- **Music and clips.** Rights to music and to model output differ by platform. The package should say what was used, but this does not check rights.
- **Quotas.** Direct posting can hit daily upload limits; the app must show the limit before a batch.
- **Review time.** Several platforms need weeks of app review. Export keeps the owner moving while waiting.

## Done when

- Phase 1: every platform on the list has a profile, and the Publishing step shows the checklist from it. Checked live in both themes and both widths.
- Phase 2A: one project shows its checklist, saves a schedule per platform, and exports a package for each chosen platform. The owner uploads one by hand successfully. Checked live.
- Phase 2B: the Distribution page lists scheduled items from two projects in date order, and "mark as uploaded" changes the state. Checked live in both themes and both widths.
- Phase 3 (later): one test video is posted to a test channel from the app, and its scheduled time is shown on the channel.

## Open questions for the owner

See the decisions in [OWNER_TODO.md](../tracker/OWNER_TODO.md) (O-40): the platform list, which accounts are the owner's and which are clients', and where tokens may be stored.
