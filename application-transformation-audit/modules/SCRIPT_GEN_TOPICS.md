# SCRIPT_GEN_TOPICS — Script Generator Topics & Channels

<!-- Broken (F-030) | IMPROVE | P1 | Script Generator Platform | Default-ON auto-refill spend & unvalidated source URLs -->

## 1. Current purpose
Provides a curated, searchable catalog of built-in and custom niches, topic types, film topics, per-niche default setups, and reusable Channel profiles that spawn one or more Script Generator runs into the Wizard.

## 2. Entry points and ownership
- **Sidebar route**: `SCRIPT_GEN_TOPICS` in `src/App.tsx:10458`, passing `onOpenWizard` and `project={{ name, state: { storyBible, references } }}` (so a channel can pull characters/narrator from the open project).
- **Channel pointer**: `src/workspaces/script-generator/currentChannel.ts`.
- **Owner**: Script Generator module (`TopicsWorkspace.tsx`, `TopicStartPage.tsx`, `ChannelPage.tsx`, `ChannelStrip.tsx`).

## 3. Core workflows and user journeys
- Browse/filter topics by niche, type, text query, state (`unused` / `progress` / `done`), and newest-first (`TopicsWorkspace.tsx:49-78`).
- Pick a topic → configure run overrides/episode count on `TopicStartPage` → spawn runs via `runsFromTopic` (`TopicsWorkspace.tsx:130-139`).
- Create/edit/delete reusable Channels with saved cast, language, style, and used/hidden topic lists (`ChannelStrip` / `ChannelEditPage`, `TopicsWorkspace.tsx:106-127`).
- Ask AI for ideas, trending topics, upcoming topics, phrase search (`findAbout`), or new topic types (`suggestTypes`) (`TopicsWorkspace.tsx:142-227`).
- Customize per-niche `NicheSetup` defaults (`view === 'setup'`) and types (`view === 'types'`).

## 4. Source files and code footprint
- `src/workspaces/script-generator/TopicsWorkspace.tsx` (548 L) — main topics UI, views, auto-refill effect.
- `src/workspaces/script-generator/TopicStartPage.tsx` (159 L), `ChannelPage.tsx` (283 L), `ChannelStrip.tsx` (77 L).
- `src/scriptgen/topics.ts` (410 L) — seed management, filtering, `askForIdeas`, `askForFound` (`L364-377`), `askForDetails`.
- `src/scriptgen/topicsAbout.ts` — `askAboutWords`, `askForTypes`.
- `src/scriptgen/channels.ts` (327 L) — channel persistence and run application.
- `src/scriptgen/topicSeedParts/part1.ts`..`part6.ts` (901 L total) — built-in topic catalog.

## 5. State, persistence, and storage model
- Uses `useLibrary()` (`settings.topicTypes`, `settings.topicSeedVersion`, `settings.topicAutoRefill`, `settings.nicheSetups`, channels) in IDB `ai-video-script-generator` v3 + `diskCopy` (`useLibrary.ts:12-21`).
- Re-reads `store.getSettings()` before saves (`TopicsWorkspace.tsx:85-96`) to reduce clobbering across concurrent saves.
- Module-level `const refilled = new Set<string>()` (`TopicsWorkspace.tsx:33`) tracks auto-refilled type IDs only for the current window session.

## 6. Data contracts and schemas
- `ScriptGenSettings.topicAutoRefill?: boolean` (`src/scriptgen/types.ts:594`) — optional boolean treated as **ON by default** (`!== false`).
- `TopicType`, `TopicRow`, `NicheSetup`, `Channel`, `FoundTopic` (`{ topic, source, note }`).
- `readFound` (`src/scriptgen/topics.ts:352-368`) maps `sourceNumber` to `hits[sourceNumber - 1].url` without validating URL scheme (`http:` / `https:`).

## 7. Cross-module dependencies and integrations
- Dynamic imports: `src/services/scriptWriterAsk.ts` (`askStructuredJson`) and `src/services/trendRuntime.ts` (`searchTrends`) (`TopicsWorkspace.tsx:145,152,174-175,204`).
- Calls `getPipelineTextAvailability` / `describePipelineTextSelection` (`pipelineTextService.ts`).
- Writes runs directly via `getScriptGenStore().runs.put(run)` and navigates via `setCurrentRunId` + `onOpenWizard`.

## 8. AI, prompt, and model usage
- **Automatic background spend**: `useEffect` at `TopicsWorkspace.tsx:273-279` silently calls `addMore(target, 'ideas', true)` whenever a type has fewer than `LOW_TOPICS` unused topics and `!refilled.has(target.id)`.
- Explicit actions: `Ideas from AI`, `Find trending`, `Find upcoming`, `Find topics about "<query>"`, `Suggest more types`, plus `askForDetails` on `TopicStartPage`.
- Note: `askForFound` (`src/scriptgen/topics.ts:364-377`) sends search snippets to the model and requires `sourceNumber` citation.

## 9. IPC, Electron, and external boundaries
- Uses `trendRuntime.searchTrends` (outbound trend sources configured in Settings) and `scriptWriterAsk` (configured LLM provider).
- Renders external links with `<a href={...} target="_blank" rel="noreferrer">` directly from `row.details.source` and `entry.source`.

## 10. Feature registry alignment
- **`F-030`** (*Script Generator Topics Auto-Refill*): **`Broken` / `IMPROVE` / `P1`**. Evidence: `TopicsWorkspace.tsx:79,277,484`; `src/scriptgen/topics.ts:364`.
- Adjacent: **`F-029`** (*Script Generator Runs, Wizard & Library*).

## 11. Current implementation status
- **Broken** due to silent default-ON background AI spend on page mount and unvalidated external `href` links.

## 12. Verified strengths and reusable assets
- Re-reads `store.getSettings()` before writes to limit race conditions during slow AI responses.
- `askForFound` (`topics.ts:352-368`) enforces that trending/upcoming topics cite an actual returned search hit (`sourceNumber`) instead of letting the LLM fabricate URLs.
- Channel integration cleanly isolates used/hidden topics and reuses open-project characters/narrator.

## 13. Bugs, broken paths, and silent failures
- **Default-ON auto-spend (`F-030`)**: `TopicsWorkspace.tsx:79` evaluates `const autoRefill = library.settings.topicAutoRefill !== false;`. Simply visiting Topics when any type in the default `Cartoon` niche is low fires an unconfirmed LLM request (`L273-279`, `refilled.add(target.id)` at `L277`). Reopening the app resets the in-memory `Set` and spends again.
- **Unvalidated `source` URLs**: `TopicsWorkspace.tsx:484` renders `<a href={row.details.source} target="_blank" rel="noreferrer">source</a>` and `L525` renders `<a href={entry.source} ...>` without checking `http:`/`https:`. Likewise `readFound` (`topics.ts:352-368`) accepts any truthy `hit.url` string (`topics.ts:374`).
- **Auto-refill ignores MCP route**: `addMore` imports `scriptWriterAsk` directly without checking `routeFor(library.settings) === 'mcp'`, calling the app model even when the user chose MCP agent mode.
- **Silent error swallowing / wrong-tab message**: `quiet = true` only clears initial message; failures during background refill still overwrite `message` unexpectedly.

## 14. Security, privacy, and URL/input validation
- **High (URL injection)**: `row.details.source` (`TopicsWorkspace.tsx:484`), `entry.source` (`L525`), and `readFound` (`topics.ts:363-374`) lack `safeExternalUrl()` (`https:`/`http:` only) validation, allowing `javascript:` or unsafe schemes from untrusted trend-source responses or imported backups.
- Relies on `rel="noreferrer"` (missing `noopener` explicitly in `L484,525`, though modern browsers imply it).

## 15. Cost, spend-guard, and quota exposure
- **P1 Auto-spend risk**: Opening Topics can burn text-model tokens with zero user click, zero confirmation, and no `PriceLine` or session budget cap.
- Manual `Ideas`, `Find trending`, `Find upcoming`, `Find about`, and `Suggest types` also run without inline spend estimates.

## 16. Performance, memory, and scalability issues
- Full `useLibrary()` reload triggers after every single topic edit/delete/toggle (`notifyLibraryChanged()`).
- `shown` and `states` recompute across the full topic catalog on every keystroke in `query`.

## 17. Duplication and architectural overlap
- `TopicsWorkspace.tsx` and `RunsWorkspace.tsx` both invoke `askStructuredJson` directly and write new runs; `ResearchStep.tsx` also calls Brave search directly rather than sharing one validated URL helper.
- Topic search duplicates trend-search query plumbing in `ProjectResearchPanel.tsx`.

## 18. Missing capabilities and UX/accessibility gaps
- Auto-refill checkbox (`TopicsWorkspace.tsx:461`) says “(uses your text model)” but is buried below the filter grid and defaults to checked.
- No per-niche/type opt-in, no cancellation button during slow trend + LLM requests, no explicit “MCP route active” warning.

## 19. Testing and verification coverage
- Pure logic tests exist under `src/scriptgen/` (`topics.test.ts`, `channels.test.ts`, etc.).
- Missing tests for default-OFF `topicAutoRefill`, MCP-route respect, and `javascript:`/`data:` URL rejection in `readFound` and UI rendering.

## 20. Target-state design and ownership
- Flip `autoRefill` default to **`false`** (`library.settings.topicAutoRefill === true`), with explicit opt-in notice and persisted daily/session cap.
- Add shared `safeHttpUrl(raw)` helper used in `readFound`, `askAboutWords`, and JSX `<a href>` rendering (omit link if invalid).
- Gate all AI actions on `aiRoute` (`mcp` vs `app`) via a unified helper.

## 21. Consolidation and integration actions
- Keep Topics as the curated ideation surface inside Script Generator; share URL sanitization and web/trend search wrappers with `SCRIPT_GEN_WIZARD` (`ResearchStep`) and `NOTEBOOKLM` (`ProjectResearchPanel`).

## 22. Migration and backward compatibility
- Existing users with `topicAutoRefill: undefined` silently become `false` (safer default); users who explicitly persisted `true` retain it (or show a one-time notice confirming auto-refill is enabled).
- Existing topics with invalid `source` URLs retain their text/note while rendering plain text instead of an anchor.

## 23. Open questions and owner decisions
- Should `topicAutoRefill` be removed entirely in favor of one-click refill on the “Running low” banner, or retained as opt-in only?
- Should auto-refill respect a separate global “Never spend automatically” toggle in Settings?

## 24. Risks and edge cases
- Untrusted trend feeds returning malformed or non-HTTP URLs (e.g., `javascript:`, `file:`) could trigger unsafe navigation if opened.
- Rapidly switching niches while `addMore` runs updates `list` from the stale closure (`TopicsWorkspace.tsx:146-160`), potentially losing concurrent topic edits!

## 25. Acceptance criteria and proof required
- Unit test verifying `topicAutoRefill === undefined` triggers **0** LLM calls on mount; setting `true` respects `aiRoute !== 'mcp'` and per-session limit.
- Unit test verifying `readFound` and `TopicsWorkspace` reject `javascript:`, `data:`, and `file:` URLs in `source`.
- Fix stale `list` closure by merging against fresh `getSettings()` inside `addMore`.

## 26. Implementation priority
- **P1** — matches `F-030` (`Broken`). Flip `topicAutoRefill` default to `false` and validate `source` URLs immediately before any release.
