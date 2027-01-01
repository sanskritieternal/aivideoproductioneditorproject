# Module Audit: `TEAM` — Team Collaboration & Sync Wrapper

> Base commit `ca9fc3d3` · App `v4.0.18` · Audit date `2026-12-29` · Classification: **Partially implemented · REFACTOR · P2**

## 1. Current purpose
Collaboration wrapper surfacing real-time presence, locks, shared-space shortcuts, and the project team/sync/chat panel (`src/workspaces/TeamWorkspace.tsx:1-73`, `src/workspaces/project-hub/TeamPhase.tsx:1-986`, `useTeamPhase.tsx:1-372`).

## 2. Current architecture
- `TeamWorkspace.tsx` (`73L`): renders `PresenceBar`, a `"Shared spaces"` grid showing `recentProjects.slice(0, 8)` (`L48-65`), and an opaque `projectHub` slot (`L67`).
- **`App.tsx:10032-10051`:** passes `projectHub={renderProjectHub(true)}`, which lazy-loads and mounts the **entire 6,038-line `ProjectHubWorkspace`** with 44+ props solely to render `TeamPhase`!
- `TeamPhase.tsx` (`986L`): **418 of 986 lines (42%) are unused copied header imports** (actual code starts at `L419`); renders collaborator controls, cloud sync config, meetings, and chat attachments (`useTeamPhase.tsx`, `372L`).

## 3. Existing functionality
- `PresenceBar` displays active collaborators, realtime status (`realtimeStatus`), `syncProvider`, active workspace/phase/shot/clip, locks, and latest agent activity (`TeamWorkspace.tsx:31-46`).
- `"Shared spaces"` lists up to 8 recent projects with click-to-open (`L50-65`).
- `TeamPhase` supports sync provider config, collaborator roles, push/pull triggers, project chat with `@mentions` and file attachments (`TeamPhase.tsx:900-980`).

## 4. Implementation status
- **Partially implemented** — `F-026` (*Team Collaboration & Sync Wrapper*, **REFACTOR**, **P2**, target: *Collaboration System*); consolidation `CON-14`.

## 5. User workflows
- Open `Team` → inspect live presence/locks → jump between recent projects → configure sync/collaborators/meetings → chat and attach reference files.

## 6. Technical dependencies
- `PresenceBar`, `ProjectHubWorkspace` (unwanted indirect dependency via `App.tsx:10049`), `TeamPhase.tsx`, `useTeamPhase.tsx`, `realtimeCollaborationService.ts`, `projectSync`, Yjs doc status (`App.tsx:10039`).

## 7. Data dependencies
- `recentProjects` (capped at 8), `projectSync`, `projectCollaboration`, `realtimePresence`, `activeCollaborativeLocks`, `latestAgentActivity`, project chat messages & attachments.

## 8. Integration points
- Mounted in `App.tsx:10032-10051` alongside `PROJECT` via `renderProjectHub(true)`.
- Interacts with cloud push/pull (`App.tsx:9811-9820`), Yjs realtime status, and `ProjectHub` lock badges.

## 9. Existing limitations
- **Heavy accidental coupling (`App.tsx:10049`):** mounting full `ProjectHubWorkspace` (`6,038L`, 44+ props, all its hooks/effects/MCP bindings) just to show `TeamPhase` creates massive overhead and couples `TEAM` to `PROJECT` internals.
- **Misleading `"Shared spaces"` (`TeamWorkspace.tsx:48-65`):** lists **all** `recentProjects.slice(0, 8)` even when projects are purely local with zero sync provider configured — only the currently open project displays `synced via ${syncProvider}` (`L61`).
- **418 lines of unused imports (`TeamPhase.tsx:1-418`):** copied header bloat from `ProjectHub` extraction.
- **Unverified remote collaboration state (`P02`):** local recents, live presence, and actually-synced cloud revisions are not clearly differentiated; offline conflict recovery UI is limited.

## 10. Missing functionality
- Real per-project sync metadata in `ProjectIndex` (whether a folder is local-only vs cloud-synced, last synced revision, pending local edits, conflict count).
- Direct mounting of `TeamPhase` without `ProjectHubWorkspace`.
- Conflict preview/resolution dialog for simultaneous offline/online edits on the same shot or asset (`P02`).
- Role-based command enforcement (Viewer vs Editor vs Director; `P02`/`PKG-24`).

## 11. UI/UX problems
- Calling strictly local folders `"Shared spaces"` misleads solo users and teams alike about which projects are actually replicated.
- `TeamPhase` chat attachments (`TeamPhase.tsx:900-916`) render inline images without lightbox/size guard, and raw `attachment.url` download links lack type cues.
- Only 8 projects fit (`slice(0, 8)` at `L53`) with no search or filter for `"Synced only"`.

## 12. Performance concerns
- Visiting `TEAM` boots the full 6,038-line `ProjectHubWorkspace` tree (plus all its `useMemo`/`useEffect` hooks and `useConceptPhase`/`useShotImageGeneration`/`useShotVideoGeneration` hook allocations) solely to render the collaboration panel!
- `TeamPhase.tsx` parses 418 unused import lines.

## 13. Security concerns
- `TeamPhase.tsx:900-916` binds `href={attachment.url}` directly on chat attachments; must validate safe schemes (`blob:`, `data:image/`, `file:` scoped to project, or `https:`) and avoid inline dangerous MIME downloads.
- Collaborative role checks must be enforced on command execution, not just UI visibility (`P02`).

## 14. Reliability concerns
- Mounting `ProjectHubWorkspace` with `teamMode=true` (`ProjectHubWorkspace.tsx:578, 584, 676, 864, 966`) relies on fragile scattered `if (teamMode) return;` guards — any newly added effect lacking that guard accidentally runs inside `TEAM`!
- No clear separation between offline local changes, failed syncs, and stale remote snapshots.

## 15. Architectural weaknesses
- `TEAM` has no standalone data/controller boundary; it depends on `ProjectHubWorkspace` as a host container.
- `TeamWorkspace` reads `syncProvider` only for the open project (`L61`), showing nothing for the other 7 entries.

## 16. Duplicate or overlapping functionality
- `"Shared spaces"` overlaps `PROJECTS` / `DASHBOARD` recent-project cards.
- `TeamPhase` is embedded inside `ProjectHub` solely for historical reasons (`App.tsx:10032-10051`).

## 17. Opportunities for consolidation
- **`CON-14` (`PKG-14`):** Mount `TeamPhase` directly from `TeamWorkspace`, removing `teamMode` entirely from `ProjectHubWorkspace.tsx` (`L578, 584, 676, 864, 966, 5213-5242`).
- Share `useTeamPhase` and `ProjectIndexService` sync metadata across `TEAM`, `PROJECTS`, and `PORTAL`.

## 18. Opportunities for AI automation
- Auto-summarize unread team chat threads, open `@mentions`, and unresolved shot review requests into an actionable daily digest.
- Semantic diff explainer during sync conflicts highlighting which shot/prompt changed on each branch.

## 19. Opportunities for professional improvement
- Separate sections clearly: **This project (sync status & revision)**, **Local-only recents**, and **Synced team spaces**.
- Display collaborator cursor/lock deep-links (jump straight to the locked shot or clip).
- Add explicit `"Offline — edits saved locally"` banner with reconnect/retry status.

## 20. Proposed future architecture
Standalone `TeamWorkspace` hosting `TeamPhase` + `useTeamPhase` directly against `ProjectContext` and `CollaborationService` (optional opt-in sync adapter per project, presence/locks via Yjs/CRDT, role enforcement, conflict previewer), completely decoupled from `ProjectHubWorkspace` and cleanly separated from `PORTAL` tenant auth (`P02`).

## 21. Recommended new features
- Per-project sync indicator (`Local only`, `Synced`, `Pending changes`, `Conflict`, `Offline`).
- Shot-level conflict preview & merge UI for divergent edits.
- Team activity feed with `@mention` notifications integrated into unified Notification Inbox (`PKG-20`).

## 22. Detailed implementation requirements
- **(`PKG-14`, `CON-14`):**
  1. Strip the 418 unused header imports from `src/workspaces/project-hub/TeamPhase.tsx:1-418`.
  2. Move `useTeamPhase` + `TeamPhase` mounting directly into `TeamWorkspace.tsx` (passing typed sync/collab callbacks from `App.tsx` / `ProjectContext`), eliminating `projectHub={renderProjectHub(true)}` (`App.tsx:10049`).
  3. Delete `teamMode` prop and guards in `ProjectHubWorkspace.tsx:578, 584, 676, 864, 966, 5213-5242`.
- **(`P02`):** Replace `"Shared spaces"` blind list (`TeamWorkspace.tsx:50-61`) with actual sync status metadata per project (`Local only` vs `Synced via <provider>` vs `Pending` / `Conflict`).
- Validate `attachment.url` scheme in `TeamPhase.tsx:900-916`.

## 23. Migration and compatibility considerations
- Keep solo offline folders working identically with zero mandatory cloud/sync login.
- Preserve existing `projectSync` and `projectCollaboration` keys inside `project.json` v2; do not mix demo/mock Portal data into live synced projects (`P02`).

## 24. Testing requirements
- Component test: mounting `TeamWorkspace` does NOT load/instantiate `ProjectHubWorkspace` chunk.
- Integration (`P02`): two users distinguishing local recents, live presence, and synced edits; simultaneous edit conflict detection + offline recovery; revoked viewer command rejection.

## 25. Acceptance criteria
- `TeamWorkspace` mounts `TeamPhase` directly without loading the 6,038-line `ProjectHubWorkspace`.
- `teamMode` branch removed from `ProjectHubWorkspace.tsx`.
- `"Shared spaces"` displays real per-project sync status instead of all `recentProjects`.
- Offline divergent edits can be inspected and recovered without data loss.

## 26. Implementation priority
- **P2 (Effort: M)** — Decoupling ships in `PKG-14` (`CON-14`); multi-user conflict/RBAC hardening ships under `P02` / `PKG-24`.
