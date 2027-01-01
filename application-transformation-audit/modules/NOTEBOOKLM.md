# NOTEBOOKLM — Research, Knowledge Graph & NotebookLM MCP

<!-- Partially implemented (F-037, F-038) | IMPROVE/EXPAND | P2 | Research & Knowledge System | 3 tabs, src/knowledge/* NOT NotebookLM, unvalidated hrefs, 420-frame rAF loop, ephemeral chat -->

## 1. Current purpose
A three-tab Research workspace (`Internal Research`, `Knowledge Graph`, `NotebookLM MCP`) combining Brave-powered internal web/news/image dossier research, an interactive SVG force-directed graph of saved reports/links/tags, and an optional Python MCP client bridge to Google NotebookLM (`notebooklm-mcp-server`).

## 2. Entry points and ownership
- **Sidebar route**: `NOTEBOOKLM` in `src/App.tsx:10551-10556` → `NotebookLMWorkspace` (`storyBible`, `setStoryBible`, `onOpenMoodboard`, `onOpenSettings`).
- **Owner**: `src/workspaces/NotebookLMWorkspace.tsx` + `src/components/{ProjectResearchPanel,KnowledgeGraphPanel,NotebookLMPanel}.tsx` + `src/services/notebookLMService.ts` + `electron/mcp-client.js`.
- **Important disambiguation**: **`src/knowledge/*` is NOT NotebookLM or this research graph!** `src/knowledge/registry.ts` (210 L) is the **Cinematic Knowledge Registry** (shot types, lighting, camera, lens, movement, composition, weather, eyeline, screenSide, costume, prop, sound, cut presets + conflict rules + prompt phrases).

## 3. Core workflows and user journeys
- **Tab 1 — `internal` (`ProjectResearchPanel`)**: builds suggested query from `storyBible`, runs Brave web/news/image search (`runProjectResearch`), stores up to 12 `researchReports` (`ProjectResearchPanel.tsx:123-128`), manages saved links, sends images to Moodboard.
- **Tab 2 — `graph` (`KnowledgeGraphPanel`)**: extracts shared term/tag/host edges from `researchReports` + `researchSources` (`KnowledgeGraphPanel.tsx:58-120`), renders interactive draggable/pinnable SVG force graph (`L380-450`).
- **Tab 3 — `notebooklm` (`NotebookLMPanel`)**: spawns/connects `uv tool run --from notebooklm-mcp-server==0.1.15 notebooklm-mcp`, lists notebooks/MCP resources/tools, previews resources, and runs Q&A chat (`NotebookLMPanel.tsx:10,43-92,131-165`).

## 4. Source files and code footprint
- `src/workspaces/NotebookLMWorkspace.tsx` (82 L) — 3-tab shell (`'internal' | 'graph' | 'notebooklm'` at `L23`).
- `src/components/ProjectResearchPanel.tsx` (627 L) — Brave research dossiers & saved sources.
- `src/components/KnowledgeGraphPanel.tsx` (451 L) — SVG force-directed research graph.
- `src/components/NotebookLMPanel.tsx` (376 L) — MCP connect, resource preview, ephemeral chat UI.
- `src/services/notebookLMService.ts` (186 L) — renderer wrapper over Electron MCP IPC.
- `electron/mcp-client.js` (264 L) — stdio Content-Length JSON-RPC client spawning `uv` (`notebooklm-mcp-server==0.1.15` at `L6-7,54`).
- *(Unrelated namesake)*: `src/knowledge/{registry.ts (210 L), coverageDoc.ts (44 L), registry.test.ts (128 L), coverageDoc.test.ts (36 L)}` — Cinematic Knowledge Registry.

## 5. State, persistence, and storage model
- `internal` and `graph` read/write `storyBible.researchReports` (capped at 12, `ProjectResearchPanel.tsx:126`) and `storyBible.researchSources` inside `project.json`.
- **Ephemeral chat**: `NotebookLMPanel.tsx:10` keeps `chatHistory` solely in React `useState` (zero `localStorage`, IDB, or `project.json` persistence); switching tabs (`NotebookLMWorkspace.tsx:66-76` unmounts inactive panels!) **immediately wipes** `chatHistory`, connection UI state, and selected notebook!
- `KnowledgeGraphPanel` node positions/pins are recalculated randomly on rebuild (`Math.random()` at `L69-70`) and not persisted.

## 6. Data contracts and schemas
- `ProjectResearchReport`: `{ id, query, mode, createdAt, overview, keyFindings, webHits, newsHits, imageHits }`.
- `ResearchSourceLink`: `{ id, url, title, notes, tags }`.
- `Notebook` (`notebookLMService.ts`) and untyped `any[]` `tools` / `resources` (`NotebookLMPanel.tsx:13-14`).

## 7. Cross-module dependencies and integrations
- Consumes `braveSearchService` (`isBraveSearchConfigured`), `runProjectResearch`, and `onOpenMoodboard`.
- `SCRIPT_GEN_WIZARD` (`ResearchStep.tsx:58,114`) reads `storyBible.researchReports` and `storyBible.researchSources` produced here to seed Step 2 Research.
- `electron/mcp-client.js` spawns external `uv` binary inheriting full `process.env` (`L54-56`).

## 8. AI, prompt, and model usage
- `internal`: uses Brave Search + optional LLM dossier synthesis inside `runProjectResearch`.
- `notebooklm`: delegates Q&A to external `notebooklm-mcp-server` (uses user's NotebookLM account/session externally).
- `graph`: purely local tokenization & force simulation (zero AI).

## 9. IPC, Electron, and external boundaries
- `electron/mcp-client.js:6-7` pins PyPI package `notebooklm-mcp-server==0.1.15` (fixing unpinned `uv` supply-chain drift, audit F-017).
- **Env inheritance**: `spawn('uv', ..., { env: process.env })` (`L54-56`) passes *every* host environment variable (including unrelated API keys/tokens) to the third-party Python package!
- `ProjectResearchPanel` and `KnowledgeGraphPanel` load remote thumbnails (`<img src={hit.thumbnailUrl}>`) and open external `<a href={...}>` links.

## 10. Feature registry alignment
- **`F-037`** (*Internal Brave Research & Knowledge Graph*): `Partially implemented / IMPROVE / P2` (`ProjectResearchPanel.tsx:123-128,558-593`; `KnowledgeGraphPanel.tsx:69-70,219,398,433`).
- **`F-038`** (*NotebookLM MCP Server Bridge*): `Partially implemented / EXPAND / P2` (`NotebookLMPanel.tsx:1-376`; `electron/mcp-client.js:6-7,54`).

## 11. Current implementation status
- **Partially implemented** — all 3 tabs work conceptually, with security hygiene issues (unvalidated `href`s, full `process.env` inheritance), CPU waste (`420`-frame `rAF` loop), and ephemeral unmounted chat.

## 12. Verified strengths and reusable assets
- `electron/mcp-client.js:6` pins `notebooklm-mcp-server==0.1.15` explicitly.
- Cross-module handoff from `ProjectResearchPanel` → `SCRIPT_GEN_WIZARD` (`ResearchStep.tsx`) preserves human source verification (never auto-ticking imported URLs).
- `ProjectResearchPanel` caps `researchReports` at 12 to bound `project.json` growth.

## 13. Bugs, broken paths, and silent failures
- **Unvalidated `href`s**: `ProjectResearchPanel.tsx:558` (`webHits`), `:572` (`newsHits`), `:593` (`imageHits`), and `KnowledgeGraphPanel.tsx:433` (`selected.url`) render `<a href={...} target="_blank" rel="noreferrer">` with **no** `http:`/`https:` scheme check!
- **420-frame unconditional `rAF` loop (`KnowledgeGraphPanel.tsx:219`)**: runs `forceRender((v) => v + 1)` **every single animation frame** for 420 frames (~7 seconds at 60 fps, or longer while dragging), re-rendering the entire React SVG tree on every tick even after energy settles!
- **Ephemeral chat wiped on tab switch**: `NotebookLMPanel.tsx:10` keeps `chatHistory` in component state only; `NotebookLMWorkspace.tsx:66-76` unmounts `NotebookLMPanel` whenever switching back to `Internal` or `Graph`, losing the entire conversation and notebook selection.
- **Unrelated `src/knowledge/*` confusion**: naming invites agents/devs to mistake `src/knowledge/registry.ts` (Cinematic Knowledge Registry) for NotebookLM/Research Graph code.
- **Non-deterministic layout**: `KnowledgeGraphPanel.tsx:69-70` seeds positions with `Math.random()`, jumping nodes on every report/link edit.

## 14. Security, privacy, and URL/input validation
- **High (URL scheme)**: add `safeHttpUrl()` to all 4 external anchors (`ProjectResearchPanel.tsx:558,572,593`; `KnowledgeGraphPanel.tsx:433`).
- **Medium (`process.env` leak)**: `electron/mcp-client.js:56` passes all host secrets to `notebooklm-mcp-server`; restrict `env` to an explicit allowlist (`PATH`, `HOME`/`USERPROFILE`, `SYSTEMROOT`, proxy vars, NotebookLM-specific vars).
- Verify stderr/error logs (`L69`) run through the unified redactor (`CON-10`).

## 15. Cost, spend-guard, and quota exposure
- Brave Search API quota applies on Tab 1; NotebookLM uses external account limits. No inline spend/quota meter for Brave or LLM report summarization.

## 16. Performance, memory, and scalability issues
- `KnowledgeGraphPanel.tsx:218-220` triggers ~420 full React reconciliations per graph mount/edit (plus `O(n²)` pairwise repulsion implied by graph tick loop). Should step positions in a ref/DOM or stop on kinetic-energy epsilon, throttling React updates or using `<canvas>`.
- `NotebookLMPanel` `tools`/`resources` (`any[]`) lack pagination/limits on large MCP servers.

## 17. Duplication and architectural overlap
- Tab 1 (`ProjectResearchPanel`) duplicates Brave search plumbing found in `SCRIPT_GEN_WIZARD` (`ResearchStep.tsx`).
- Workspace ID `NOTEBOOKLM` understates its actual role (3-tab Research Hub; `NotebookLM MCP` is only 1 of 3 tabs).
- `src/knowledge/*` shares the word “knowledge” with `KnowledgeGraphPanel` despite serving cinematic shot presets.

## 18. Missing capabilities and UX/accessibility gaps
- No persisted per-project NotebookLM chat threads or “Save answer as research note” button bridging Tab 3 → Tab 1 / `ScriptGen`.
- No graph layout reset / deterministic seed / export SVG button.
- Switching tabs discards `NotebookLMPanel` UI state (use hidden mount or lift state).

## 19. Testing and verification coverage
- `src/knowledge/registry.test.ts` (128 L) and `coverageDoc.test.ts` (36 L) test the **Cinematic Knowledge Registry**, NOT NotebookLM/Research!
- Zero unit tests found in `src/` for `KnowledgeGraphPanel` layout/tokenization, `ProjectResearchPanel` URL sanitization, or `NotebookLMPanel` chat persistence.

## 20. Target-state design and ownership
- Rename UI/docs clearly (“Research” with 3 tabs; rename `src/knowledge/` docs or clarify Cinematic Presets Registry vs Research Graph).
- Persist NotebookLM chat history and selected notebook ID in `project.json` (or scoped IDB), and push cited answers directly into `storyBible.researchReports` / `researchSources`.
- Replace `rAF` `forceRender` loop with kinetic-energy convergence + deterministic seeded placement + shared `safeHttpUrl`.
- Restrict `electron/mcp-client.js` spawned `env` to an allowlist.

## 21. Consolidation and integration actions
- Share Brave Search client and `safeHttpUrl` with `SCRIPT_GEN_TOPICS` and `SCRIPT_GEN_WIZARD` (`ResearchStep`).
- Apply **`CON-10`** secret redaction to `electron/mcp-client.js` stderr logging.

## 22. Migration and backward compatibility
- Keep workspace enum ID `'NOTEBOOKLM'` as route alias (avoid breaking saved links/tests) while labeling it **Research**.
- Old projects without saved NotebookLM chat history load cleanly with empty thread list.

## 23. Open questions and owner decisions
- Should NotebookLM chat threads persist inside `project.json` or stay local to the user profile (privacy of external notebook answers)?
- Should `electron/mcp-client.js` require explicit user opt-in before invoking `uv` to download PyPI packages?

## 24. Risks and edge cases
- `uv` missing from user `PATH` fails NotebookLM tab connection with raw spawn errors; check UX message clarity.
- Full `process.env` forwarding risks exposing unrelated provider API keys to a third-party MCP subprocess.

## 25. Acceptance criteria and proof required
- Non-HTTP URLs (`javascript:`, `data:`) in `webHits`, `newsHits`, `imageHits`, or `researchSources` do not render clickable `href` anchors.
- `KnowledgeGraphPanel` halts simulation on low energy or unmount and stays deterministic on re-render (no `Math.random()` jump).
- Switching Research tabs preserves `NotebookLMPanel` chat history and selected notebook; `mcp-client.js` strips non-allowlisted API keys from subprocess `env`.

## 26. Implementation priority
- **P2** — aligns with `F-037` / `F-038`. Quick security wins (`safeHttpUrl` + `mcp-client.js` env allowlist) can ship earlier alongside P0/P1 security hardening.
