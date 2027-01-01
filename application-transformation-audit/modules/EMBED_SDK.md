# EMBED_SDK — Storyboard Embed Bridge & Published SDK Package

<!-- Module audit | Feature IDs: F-103 | Priority: P0 -->

## 1. Current purpose
Embeds the Story Project planning workspace inside third-party host applications via an `<iframe>` and bidirectional `window.postMessage` bridge, shipped as both an in-app renderer host/component (`src/sdk/*`) and a standalone npm-style package (`packages/storyboard-embed-sdk/*`) with Zod/runtime schema validation.

## 2. Entry points & file inventory
- `src/sdk/` (5 files, 992L): `index.ts` (13L), `StoryProjectEmbed.tsx` (428L), `StoryProjectPage.tsx` (270L), `storyProjectEmbedHost.ts` (209L), `storyProjectDefaults.ts` (72L).
- `packages/storyboard-embed-sdk/` (7 files): `package.json` (30L), `tsconfig.json` (16L), `README.md` (64L), `package-lock.json` (41L), `src/index.ts` (240L), `src/types.ts` (106L), `src/schema.ts` (214L).
- HTML mount: `embed.html` (34L) loading `/src/embed.tsx`.

## 3. Current architecture & runtime flow
Host apps instantiate `StoryProjectEmbedClient` (from `packages/storyboard-embed-sdk/src/index.ts` or duplicated `src/sdk/storyProjectEmbedHost.ts`), which appends `allowedOrigins` and `sessionToken` as URL query params (`L85-89` / `L76-80`) and assigns `iframe.src`. Inside the iframe, `StoryProjectEmbed.tsx` parses those query params (`L100-115`), posts `STORY_PROJECT_EMBED_READY` (`L235`), listens for `STORY_PROJECT_INIT` and update messages (`L238-265`), and exchanges state/event payloads over `postMessage`.

## 4. Feature inventory & registry IDs
- `F-103` (IMPROVE, P0): Storyboard Embed SDK & Host PostMessage Bridge (`src/sdk/*`, `packages/storyboard-embed-sdk/*`).

## 5. Key dependencies & callers
Standalone package carries Zod schemas (`packages/storyboard-embed-sdk/src/schema.ts`) and TypeScript types (`types.ts`). In-app embed relies on React and `embed.html` (which still pulls CDN Tailwind + legacy `pdf.js/2.16.102`, tracked under `F-102`).

## 6. Data structures, storage & persistence
State lives in React (`StoryProjectEmbed.tsx` `stateRef`), initialized via `STORY_PROJECT_INIT` payload (`DEFAULT_STORY_BIBLE` fallback at `L260`) and synchronized via `STORY_PROJECT_STATE` / `STORY_PROJECT_EVENT` messages. No direct disk persistence occurs inside the SDK wrapper.

## 7. External integrations & IPC/network surfaces
Browser cross-origin `window.postMessage` channel between host window and `<iframe>` (`embed.html`). Query string parameters on iframe URL (`allowedOrigins`, `origin`, `sessionToken`, `token`, `allowedPhases`, `initialPhase`, `allowedFeatures`, `disabledFeatures`).

## 8. Security, privacy & trust boundaries
- **Fail-open origin check in embed** (`src/sdk/StoryProjectEmbed.tsx:210-217`): if `!allowedOrigins.length`, `isOriginAllowed()` returns `true` (`L212`) — accepting messages from ANY origin when omitted. Wildcard `'*'` is also permitted (`L200,213`).
- **Fail-open target/origin check in host** (`src/sdk/storyProjectEmbedHost.ts:151`, `packages/storyboard-embed-sdk/src/index.ts:164`): `if (target && target !== '*' && origin && origin !== target) return;` skips validation whenever `event.origin` is empty string or `target === '*'`.
- **Missing `event.source` verification** (`StoryProjectEmbed.tsx:238-255`, `storyProjectEmbedHost.ts:147-155`, `packages/storyboard-embed-sdk/src/index.ts:160-166`): neither host nor embed verifies `event.source === window.parent` (embed) or `event.source === this.iframe.contentWindow` (host), allowing sibling tabs/iframes on matching or wildcard origins to spoof messages.
- **Optional token bypass in host** (`storyProjectEmbedHost.ts:152`, `packages/storyboard-embed-sdk/src/index.ts:165`): `if (this.sessionToken && event.data?.token && event.data.token !== this.sessionToken) return;` — if an attacker simply **omits** `event.data.token`, the guard is bypassed!
- **Secrets in URL query string** (`storyProjectEmbedHost.ts:76-80`, `packages/storyboard-embed-sdk/src/index.ts:85-89`, `StoryProjectEmbed.tsx:100-115`): `sessionToken` and `allowedOrigins` are serialized into `iframe.src` query params, leaking tokens into Referer headers, browser history, proxy/server access logs, and crash dumps.
- **Predictable ID generation** (`storyProjectEmbedHost.ts:98`, `packages/storyboard-embed-sdk/src/index.ts:107`): falls back to `` `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}` `` (`Math.random()` is non-cryptographic).
- **Disabled message validation by default** (`packages/storyboard-embed-sdk/src/index.ts:126`): `this.validateMessages = options.validateMessages ?? false;` — untrusted `postMessage` payloads skip Zod schema validation unless host explicitly opts in.
- **Unrestricted `null` target origin** (`StoryProjectEmbed.tsx:228`): sends `postMessage(..., targetOrigin === 'null' ? '*' : targetOrigin)`, broadcasting `sessionToken` in outbound messages (`L227`) to `'*'` when sandboxed.

## 9. Correctness bugs & broken paths
- **Phase enum drift**: `packages/storyboard-embed-sdk/src/types.ts:19` defines phase `'library'`, while `src/sdk/StoryProjectEmbed.tsx:70-71` maps `world` / `worldbuilding` -> `'worldbuilding'`. Hosts configuring `allowedPhases`/`initialPhase` via SDK types diverge silently from the rendered component.
- **`sessionValidated` skip** (`StoryProjectEmbed.tsx:202`): initializes `sessionValidated` to `!sessionToken`; combined with fail-open origin parsing, missing query params silently skip handshake validation.
- Duplicate `token` sent both at message top level and inside `STORY_PROJECT_INIT` payload (`storyProjectEmbedHost.ts:143,175`, `packages/storyboard-embed-sdk/src/index.ts:156,206`).

## 10. Performance, limits & resource management
No message-size cap or rate limit exists on `handleMessage` in either host or embed; huge state payloads repeatedly clone across structured clone boundaries.

## 11. Error handling, retries & observability
Schema validation errors call `onValidationError` only when `validateMessages` is explicitly enabled (`packages/storyboard-embed-sdk/src/index.ts:177-194`). Origin/token mismatches silently `return` with zero structured diagnostic hook, complicating legitimate integration debugging.

## 12. Cost, billing & spend-guard implications
Embed mode does not directly invoke paid generation endpoints inside the bridge itself, though spoofing `STORY_PROJECT_INIT` or state updates could poison downstream project payloads sent to paid generation in a host studio.

## 13. Duplication, overlap & drift
`src/sdk/storyProjectEmbedHost.ts` (209L) duplicates nearly the entire host client class in `packages/storyboard-embed-sdk/src/index.ts` (240L) — diverging on `validateMessages` and Zod schemas, and creating dual security fix surfaces.

## 14. Documentation & contract drift
`packages/storyboard-embed-sdk/README.md` documents the SDK contract while `types.ts:19` (`'library'`) disagrees with `StoryProjectEmbed.tsx:71` (`'worldbuilding'`). Security posture of query-param `sessionToken` and default-off `validateMessages` is unsafe relative to modern iframe integration expectations.

## 15. Test coverage & verification gaps
Zero unit or integration tests exist in `src/sdk/` or `packages/storyboard-embed-sdk/`. No adversarial `postMessage` tests verify origin spoofing, missing `token`, wrong `event.source`, malformed Zod payloads, or phase enum parity.

## 16. CI, build & release coverage
**Omitted from CI**: `.github/workflows/pr-checks.yml` only runs root `tsc -p tsconfig.build.json --noEmit` and `npm test` — it neither typechecks nor builds nor tests `packages/storyboard-embed-sdk/`! Drift between `src/sdk/` and `packages/` goes undetected.

## 17. Compatibility & migration risks
Changing `allowedOrigins` to fail-closed and removing `sessionToken` from URL query strings is a breaking change for any external host relying on the old query-param contract. Move behind a versioned handshake (`protocolVersion: 2`) using `MessageChannel` (`port1`/`port2`) or ephemeral fragment/POST handshake while emitting clear deprecation warnings if legacy hosts connect.

## 18. Missing capabilities & industry gaps
Missing `MessageChannel` dedicated port transfer, nonce/challenge handshake, CSP `frame-ancestors` header enforcement (`embed.html`), cryptographic `crypto.randomUUID()` requirement, version negotiation, payload size bounds, and origin allowlist provisioning server-side.

## 19. Recommended target architecture
Delete the duplicate `src/sdk/storyProjectEmbedHost.ts` and consume `packages/storyboard-embed-sdk` as the single source of truth (workspace package or path alias). Replace query-param tokens with an explicit `MessageChannel` handshake after verifying strict `event.origin` and `event.source`. Default `validateMessages = true` and share one `StoryProjectPhase` enum across SDK and `src/sdk/StoryProjectEmbed.tsx`.

## 20. Consolidation & decoupling plan
1. Make `src/sdk/storyProjectEmbedHost.ts` re-export `packages/storyboard-embed-sdk` (then remove duplicate).
2. Extract shared `StoryProjectPhase` and message schemas so `'library'` vs `'worldbuilding'` cannot drift.
3. Move `embed.html` onto bundled assets + strict CSP `frame-ancestors` (`F-102`).
4. Add `packages/storyboard-embed-sdk` typecheck, build, and tests to `.github/workflows/pr-checks.yml`.

## 21. UX / operator / developer experience impact
Strict validation and explicit `onValidationError` / rejected-origin callbacks (dev console warnings without leaking tokens) make host integration far easier to debug than silent drops.

## 22. AI & agent integration opportunities
Once the embed bridge is authenticated and schema-validated, external host apps can safely embed constrained storyboard/planning panes with deterministic phase limits for agent-assisted pre-production.

## 23. Concrete acceptance criteria
- `StoryProjectEmbed.tsx`: fails closed if `allowedOrigins` empty or contains `'*'`; requires `event.source === window.parent`; never broadcasts `sessionToken` to `'*'`.
- Host client (`packages/storyboard-embed-sdk/src/index.ts` & `storyProjectEmbedHost.ts`): requires `event.source === this.iframe.contentWindow`, exact non-empty `event.origin === target`, and **strict** `event.data?.token === this.sessionToken` (rejects missing token!).
- Removes `allowedOrigins` and `sessionToken` from URL query strings (`MessageChannel` or `STORY_PROJECT_INIT` over verified origin).
- Replaces `Math.random()` fallback with `crypto.randomUUID()` / `crypto.getRandomValues()` (throws if unavailable).
- Defaults `validateMessages` to `true`.
- Reconciles `'library'` vs `'worldbuilding'` phase ID across `types.ts`, `schema.ts`, and `StoryProjectEmbed.tsx`.
- Adds `packages/storyboard-embed-sdk` build/typecheck/tests to CI.

## 24. Verification & proof plan
Add Vitest/node tests covering: missing `token` rejected, mismatched `event.origin` rejected, wrong `event.source` rejected, empty `allowedOrigins` rejected, invalid Zod state rejected by default, phase enum parity assertion against `StoryProjectEmbed.tsx`, and URL builder confirming zero `sessionToken`/`allowedOrigins` in query string.

## 25. Dependencies, blockers & open owner questions
- Confirm whether `packages/storyboard-embed-sdk` has external consumers requiring a major-version bump (`v2`) or deprecation shim for query-param auth.
- Define approved production `frame-ancestors` origins for `embed.html` (`F-102`).

## 26. Implementation priority
**P0 (security boundary)** — fix `postMessage` origin/`event.source`/missing-token bypasses, query-string secret leakage, `Math.random()` fallback, default-on Zod validation, `'library'` vs `'worldbuilding'` drift, and CI omission.
