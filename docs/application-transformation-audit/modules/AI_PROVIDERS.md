# Module Audit: `AI_PROVIDERS` — AI Provider Adapters & Model Registry

**Snapshot:** `v4.0.24` (`1323b963`) | **Group:** AI Infrastructure | **Status:** Partially implemented | **Decision:** `CENTRALIZE` | **Priority:** `P0`

## 1. Current purpose

`AI_PROVIDERS` (AI Provider Adapters & Model Registry) serves the **AI Infrastructure** stage of AI Video Production Editor (`v4.0.24`, commit `1323b963`). Core/platform/backend subsystem verified in v4.0.24.

## 2. Current architecture

Registered in `src/types.ts` / `src/workspaces/studioToolsRegistry.ts` or core subsystem path (`src/services/aiProviderDefaults.ts, src/services/modelCapabilityRegistry.ts`). Integrated through the Electron IPC bridge (`256` unique handlers) and React shell (`src/App.tsx`, `10,351` lines).

## 3. Existing functionality

Verified at `v4.0.24` (`1323b963`). Source anchor: `src/services/aiProviderDefaults.ts, src/services/modelCapabilityRegistry.ts`. Current status: **Partially implemented**.

## 4. Implementation status

**Partially implemented** — Primary decision: **CENTRALIZE** (P0).

## 5. User workflows

Accessed inside the `AI Infrastructure` workflow area via sidebar navigation or MCP automation (`59` modules / `595` literal tool names).

## 6. Technical dependencies

Depends on `APP_SHELL`, shared services in `src/services/`, and Electron IPC handlers where desktop file/FFmpeg/provider access is required.

## 7. Data dependencies

Reads/writes project JSON/IndexedDB state (`35` literal `localStorage` keys across `src/`) and media references.

## 8. Integration points

Exposes cross-module hooks, timeline/media bin callbacks, and/or MCP tools within the `v4.0.24` studio graph (`42` two-module cycles repo-wide, down from `77` at `4.0.18`).

## 9. Existing limitations

See `tasks.md` (`39` open rows repo-wide) and [06-FEATURE-GAP-ANALYSIS.md](../06-FEATURE-GAP-ANALYSIS.md). Live paid-provider verification remains pending for external APIs.

## 10. Missing functionality

Tracked relative to the Calm Studio blueprint in [21-TARGET-PRODUCT-BLUEPRINT.md](../21-TARGET-PRODUCT-BLUEPRINT.md) and [10-UI-UX-TRANSFORMATION.md](../10-UI-UX-TRANSFORMATION.md).

## 11. UI/UX problems

Target alignment follows `DESIGN.md` Calm Dark/Light tokens, 6-mode navigation, and 4-zone workbench patterns where applicable.

## 12. Performance concerns

Large files (such as `src/App.tsx` at `10,351` lines) and `460` silent `catch` blocks across `273` files remain repo-wide modernization targets.

## 13. Security concerns

Maintain Electron context isolation, `spendGuard.ts` normalized limits (`APP-1286` fixed), SHA-256 plugin checks, and fix the noticed CSP `form-action`/`child-src` warning.

## 14. Reliability concerns

Background runs (`RUNS`) and CLI agent turn undo/wait (`APP-1289`) landed by `1323b963`. Continue expanding end-to-end regression tests.

## 15. Architectural weaknesses

Repo retains `3` separate `editOps.ts` files (`edit-pro`, `cut-pro`, `sound-pro`), `32` duplicate `src/` basenames, and `42` two-module cycles.

## 16. Duplicate or overlapping functionality

Cross-checked against [07-DUPLICATION-AND-OVERLAP-ANALYSIS.md](../07-DUPLICATION-AND-OVERLAP-ANALYSIS.md) and [feature-consolidation-map.json](../feature-consolidation-map.json).

## 17. Opportunities for consolidation

Consolidations completed in `4.0.23` (`Moodboard`, `Looks`, `Node Studio/Natron`, `Set Design Classic`, `PDF/DOCX reading`). Remaining target: `CENTRALIZE`.

## 18. Opportunities for AI automation

Connect to bounded AI Crew roles (`AI_ASSISTANT` + local CLI agents with per-turn undo) and explicit human checkpoints.

## 19. Opportunities for professional improvement

Align with cinematic/editorial standards documented in [13-CINEMATIC-PRODUCTION-CAPABILITIES.md](../13-CINEMATIC-PRODUCTION-CAPABILITIES.md).

## 20. Proposed future architecture

Retain all working `v4.0.24` capabilities inside the target Calm Studio architecture defined in [21-TARGET-PRODUCT-BLUEPRINT.md](../21-TARGET-PRODUCT-BLUEPRINT.md).

## 21. Recommended new features

Scoped cleanly in [25-PRIORITIZED-MASTER-BACKLOG.md](../25-PRIORITIZED-MASTER-BACKLOG.md) without discarding existing investments.

## 22. Detailed implementation requirements

Implement inside `F:\wt-calm-studio` (branch `redesign/calm-studio`) for UI/UX changes; preserve backwards compatibility with existing project folders.

## 23. Migration and compatibility considerations

Existing project folders, `localStorage` keys, and IPC contracts must load cleanly or migrate with backup copies (pattern established in `4.0.23–4.0.24`).

## 24. Testing requirements

Node unit tests (`1,074` test files across repo), `npx tsc -p tsconfig.build.json --noEmit`, `npm run tasks:check`, and dark/light 1600/1024 UI checks.

## 25. Acceptance criteria

Zero regressions against `v4.0.24` (`1323b963`), passing unit/typecheck/build gates, and verified live UI behavior before merging.

## 26. Implementation priority

**P0** — Primary action: **CENTRALIZE**.
