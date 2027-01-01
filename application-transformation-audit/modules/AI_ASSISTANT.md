# AI_ASSISTANT — AI Production Copilot & Live Conversation

> Registry: `F-087` · Status: **Broken** · Action: **REFACTOR** · Priority: **P0** · Target: Assistant Context & Permissions Hub

## 1. Current purpose
Provides the in-editor AI copilot supporting Gemini API, local LLM, and CLI agent sessions (Claude Code, Codex, Gemini CLI) with tool execution, project-scoped conversation threads, document/image attachments, behavior memory commands, and optional Gemini Live voice conversation.

## 2. Entry points & routes
Built-in sidebar workspace `AI_ASSISTANT` under group `REVIEW` (all UI modes) plus embedded/popup panels driven by `src/components/AIAssistant.tsx` (1,333L). Live voice launches `src/components/LiveConversation.tsx` (161L).

## 3. Feature inventory & registry IDs
- `F-087` (`AI_ASSISTANT`): Multi-backend chat, tool-calling loop, CLI agent ACP bridge, local thread persistence/search/export, `/remember` & `/clear-*` commands, image/doc attachments, and live voice conversation.

## 4. Current status & completeness
**Broken (P0).** Core multi-backend chat and thread management exist, but multiple verified defects affect routing truthfulness, API key checks, unbounded tool loops, synchronous `localStorage` thrashing on scroll, silent image drops on CLI agent turns, and deprecated audio capture APIs.

## 5. User flows & operator experience
Select backend (`gemini`, `local`, or installed CLI agent), attach documents or an image, submit via button or Enter, approve CLI permissions inline, or switch to live voice conversation. `/remember`, `/clear-memory`, and `/clear-chat` execute locally (`AIAssistant.tsx:665-689`).

## 6. Architecture & file map
- UI: `src/components/AIAssistant.tsx` (1,333L), `src/components/LiveConversation.tsx` (161L), `src/components/AgentCandidates.tsx`, `src/components/ModelsConnectionsList.tsx`.
- Services: `src/services/assistantConversations.ts` (322L), `src/services/assistantBackends.ts`, `src/services/agentRegistry.ts` (59L), `src/services/liveConversation.ts`.
- Main process: `electron/local-agents.js`.

## 7. State, persistence & storage
All project threads, messages, drafts, attachments (including base64 `dataUrl` at `assistantConversations.ts:13`), and `scrollTop` (`:34`) serialize into a single `localStorage` key `assistant_conversations_v1` (`:3`). `saveAssistantConversationStore` (`:135-140`) writes the entire store synchronously and dispatches `ASSISTANT_STORE_CHANGED_EVENT`.

## 8. IPC, backend & filesystem boundaries
CLI agent turns communicate with `electron/local-agents.js` via `onLocalAgentEvent` (`AIAssistant.tsx:387-425`) supporting streaming chunks, tool-call status updates, session IDs, and permission prompts. Gemini Live opens a direct microphone stream (`getUserMedia`) and `v1beta` WebSocket session (`LiveConversation.tsx:21-24,89-93`).

## 9. AI models, routing & spend guards
- Text turns dispatch to `local`, `gemini`, or CLI agents (`claude-code`, `codex`, `gemini-cli`) registered in `src/services/agentRegistry.ts:25-30` (6 unverified candidates listed at `:32-39`).
- Image attachments in hosted/local chat call `analyzeImage()` (`AIAssistant.tsx:713`) instead of the selected text backend, risking unexpected remote transfer if the user selected `local` text chat.
- Live voice tracks usage via `LIVE_DOLLARS_PER_MINUTE` / `recordUsage`.

## 10. MCP tools & automation surface
Not itself an MCP module (`mcpPrefixes: []`). Instead consumes studio tool declarations and `toolExecutor` passed from `src/App.tsx` during the function-calling loop (`AIAssistant.tsx:722-753`).

## 11. Dependencies & cross-module coupling
Shares `ASSISTANT_UNSAVED_ID_KEY` with `LAYER_SPLIT` (`splitApp.ts:7`) and `photoEditor`. Consumes `BUILT_IN_AGENTS` / `CANDIDATE_AGENTS` from `src/services/agentRegistry.ts` alongside `ModelsConnectionsList` and `AgentCandidates`.

## 12. Overlap, duplication & consolidation targets
Agent permission handling and tool execution diverge between the in-app chat loop (`AIAssistant.tsx:722-753`), CLI agents (`electron/local-agents.js`), and MCP (`src/mcp/paidApproval.ts`). Consolidate behind one policy/permission gate and attachment router.

## 13. Verified bugs & defects
1. **Unbounded `while (true)` tool loop:** `src/components/AIAssistant.tsx:722` loops indefinitely as long as the model returns `functionCalls`, with zero iteration cap or loop-break safeguard.
2. **Full `localStorage` write on every scroll:** `src/components/AIAssistant.tsx:1207` runs `onScroll={(event) => patchActiveThread({ scrollTop: event.currentTarget.scrollTop })}`, calling `saveAssistantConversationStore` (`assistantConversations.ts:135-140`) to `JSON.stringify` the entire conversation store (including inline base64 `dataUrl` images) on every scroll event.
3. **Wrong Gemini key guard:** `src/components/AIAssistant.tsx:701` checks `if (agentChoice === 'gemini' && !apiKeyReady)` instead of `geminiKeyReady` computed at `:266-270`, even though `apiKeyReady` is `true` when any non-Gemini key (e.g. fal/Replicate) is saved.
4. **Silently dropped image on local-agent turn:** `src/components/AIAssistant.tsx:692` calls `handleLocalAgentTurn(userMessageText, attached)` (`:435`), forwarding only document attachments and ignoring pending `image`.
5. **Hidden remote image routing:** On `agentChoice === 'local'`, image turns bypass local chat readiness/routing at `:713` and invoke `analyzeImage()`, which may send pixels to Gemini depending on picture-check settings.
6. **Deprecated `ScriptProcessorNode`:** `src/components/LiveConversation.tsx:27` uses `microphone.context.createScriptProcessor(4096, 1, 1)` on the main thread instead of `AudioWorkletNode`.

## 14. Security, privacy & safety risks
Local-chat users attaching an image lack pre-send disclosure of the actual recipient provider, violating strict local-only expectations. Unbounded tool loops risk runaway API spend and mutating calls without per-turn budgets. Base64 images inside `localStorage` can exhaust quota and crash thread persistence.

## 15. Performance & scalability risks
Synchronous full-store JSON serialization on every scroll (`:1207`) stalls UI frames dramatically once threads accumulate images or long transcripts. `ScriptProcessorNode` runs audio resampling on the UI thread, causing glitches under load.

## 16. UX, accessibility & design-token compliance
Message list sets `aria-live="polite"` (`:1207`). Inline agent registry clearly marks unverified candidate steps as `'not-run'` (`agentRegistry.ts:53-59`). Needs visible per-attachment recipient badges and a Stop/turn-limit notice on tool loops.

## 17. Error handling, resilience & observability
Agent errors report once via `agentTurnOwnedRef` (`:417`); panel reloads avoid stale overwrites via `ASSISTANT_STORE_CHANGED_EVENT` (`assistantConversations.ts:127-139`). Still lacks QuotaExceeded recovery when saving large base64 attachments.

## 18. Testing & verification coverage
`src/services/agentRegistry.test.ts` exists (plus `assistantBackends.test.ts` / `assistantConversations.test.ts` referenced in prior audit stubs). Gaps: no test covering `while (true)` iteration cap, scroll debouncing/exclusion from `localStorage`, `!geminiKeyReady`, local-agent image rejection/forwarding, or `AudioWorkletNode`.

## 19. Documentation, guide & tracker alignment
Page guide exists at `docs/pages/PAGE_AI_ASSISTANT.md`. Update when adding local-only policy disclosure, tool-loop limits, and attachment-recipient badges.

## 20. Data migration & compatibility
Keep `assistant_conversations_v1` readable; migrate inline `dataUrl` blobs lazily to IndexedDB/disk attachment handles and move ephemeral `scrollTop` out of persisted JSON into in-memory React state or a separate lightweight key.

## 21. Recommended action (KEEP / IMPROVE / REFACTOR / EXPAND)
**REFACTOR** — Fix P0 correctness, privacy-routing, storage-thrash, and loop-safety defects immediately, and separate attachment storage and voice capture from `AIAssistant.tsx`.

## 22. Target architecture & shared-system reuse
Introduce an attachment-routing resolver displaying effective provider/cost per item, a shared tool-loop runner with max-step cap + `paidApproval.ts` integration, IndexedDB/file attachment storage, and an `AudioWorkletNode` capture processor.

## 23. Concrete implementation changes
1. Cap the loop at `AIAssistant.tsx:722` (e.g. `MAX_TOOL_ITERATIONS = 16`) with cancellation and a clear user notice.
2. Replace `:701` `!apiKeyReady` with `!geminiKeyReady`.
3. Remove `scrollTop` from `saveAssistantConversationStore` writes (keep in a ref/map or debounced tiny key outside `assistant_conversations_v1`).
4. Pass or explicitly reject pending `image` in `handleLocalAgentTurn` (`:435,692`) and disclose/enforce recipient routing for image turns under `local` mode (`:713`).
5. Move inline `dataUrl` attachments out of `localStorage` into IndexedDB or project files.
6. Replace `createScriptProcessor(4096, 1, 1)` at `LiveConversation.tsx:27` with an `AudioWorkletNode`.

## 24. Acceptance criteria & verification gate
Tests with stubbed transports prove: tool loops halt after max iterations; scrolling triggers zero `localStorage.setItem` calls; non-Gemini keys block Gemini turns at `:701`; CLI agent turns never silently drop images; local-only mode makes zero remote calls; `LiveConversation` captures PCM via `AudioWorkletNode`.

## 25. Dependencies, risks & rollout notes
Coordinate unified permissions with `MCP` (`paidApproval.ts`). Highest user-facing impact in this audit batch; land fixes in small PRs (loop cap + key check + scroll fix first, then attachment migration + worklet).

## 26. Implementation priority
**P0** (Effort: **L**, Complexity: **High**, Risk: **Medium**) — Unbounded tool loops, key-guard bug, hidden remote image routing, and scroll-triggered `localStorage` writes are immediate reliability and privacy defects.
