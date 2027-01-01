# HOSTED_PORTAL_API — Hosted Serverless API, BYOK Vault, Billing & Web HTML

<!-- Module audit | Feature IDs: F-101, F-102 | Priority: P0 -->

## 1. Current purpose
Provides the optional hosted web layer deployed via Vercel (`vercel.json`): marketing landing page (`landing.html`), embed host (`embed.html`), team/billing web portal (`src/portal/*`), Stripe Checkout/Portal/Webhook handlers (`api/stripe/*`), team BYOK key vault and proxy (`api/byok/*`, `server/byok/*`), and usage/credit deduction (`api/usage/record.js`).

## 2. Entry points & file inventory
- `api/` (17 files): `auth/login.js` (7L), `health.js` (3L), `projects/index.js` (9L), `teams/index.js` (8L), `types.ts` (11L), `billing/{bootstrap,customer,status}.js` (401L), `byok/{keys,limits,proxy}.js` (432L), `stripe/{checkout,create-checkout-session,create-portal-session,portal,webhook}.ts` (653L), `usage/record.js` (306L).
- `server/byok/` (4 files, 591L): `common.js` (78L), `limits.js` (117L), `pricing.js` (178L), `vault.js` (118L).
- `src/portal/` (16 files): `PortalApp.tsx` (107L), `pages/Billing.tsx` (1,121L), `pages/Login.tsx` (72L), `services/auth.ts` (158L), `services/dataService.ts` (69L), `portal.css` (627L), plus router/layout/project/team views.
- `src/landing/` (7 files): `LandingPage.tsx` (235L), `landingSections.tsx` (537L), `LandingFooter.tsx` (96L), `LandingNav.tsx` (119L), `LandingLayout.tsx` (91L), `usePageTranslation.ts` (15L), `imprintAddress.test.ts` (34L).
- Root config & HTML: `vercel.json` (29L), `index.html` (27L), `landing.html` (64L), `embed.html` (34L).

## 3. Current architecture & runtime flow
`vercel.json:2-4` runs `npm run build:web` and publishes `dist/`. Desktop and portal clients call `/api/*` directly (e.g., `src/App.tsx:2904,3202,8773`, `src/portal/pages/Billing.tsx:254-657`, `src/services/byokProxyClient.ts:116`, `src/services/subscriptionService.ts:42,75,106`), proving `api/` is **LIVE-wired** in production rather than dead code. Serverless handlers authenticate via Supabase JWT (`authorizeTeamMember`), read/write Postgres tables (`docs/supabase-billing.sql`, `docs/supabase-schema.sql`), encrypt BYOK keys in `server/byok/vault.js`, and forward requests via `fetch()`.

## 4. Feature inventory & registry IDs
- `F-101` (REDESIGN, P0): Hosted BYOK proxy, billing, auth & Stripe API (`api/*`, `server/byok/*`).
- `F-102` (IMPROVE, P1): Marketing HTML pages, web CSP, version/repo drift & portal auth fallback (`index.html`, `landing.html`, `embed.html`, `src/portal/services/auth.ts`, `vercel.json`).

## 5. Key dependencies & callers
Depends on `@supabase/supabase-js`, `stripe` (`^14.25.0`), `@stripe/stripe-js`, `micro`, Node `crypto`. Active callers span `src/App.tsx:2904,3202,8773`, `src/portal/pages/Billing.tsx:254,288,313,317,441,482,545,589,624,657`, `src/services/byokProxyClient.ts:116`, and `src/services/subscriptionService.ts:42,75,106`.

## 6. Data structures, storage & persistence
Backed by 13 Supabase SQL tables: 4 core (`teams`, `team_members`, `projects`, `usage_events` in `docs/supabase-schema.sql`, RLS in `docs/supabase-rls.sql`) and 9 billing/BYOK (`billing_accounts`, `billing_events`, `billing_plans`, `team_billing`, `credit_ledger`, `customer_profiles`, `byok_provider_keys`, `byok_spend_limits`, `byok_spend_ledger` in `docs/supabase-billing.sql`). Portal auth stores fallback user objects in client storage when Supabase is unconfigured (`src/portal/services/auth.ts:112-121`).

## 7. External integrations & IPC/network surfaces
- Stripe API (`checkout.sessions.create`, `customers.create/update`, billing portal, webhook signature verification).
- Supabase Auth & PostgREST service-role admin client.
- Outbound BYOK provider HTTP proxy (`api/byok/proxy.js:169`).
- External CDNs in HTML: `aistudiocdn.com` (React 19, `@google/genai`, `vite`, `@vitejs/plugin-react`), `cdn.tailwindcss.com`, `cdnjs.cloudflare.com` (pdf.js `2.16.102`).

## 8. Security, privacy & trust boundaries
- **Demo auth stub deployed in `api/`** (`api/auth/login.js:1-7`): accepts any `email`, returns hardcoded `{ token: 'demo-token', user: { id: 'user-001', email, role: 'owner' } }` with zero password/OTP check.
- **Portal mock-owner fallback** (`src/portal/services/auth.ts:112-121`): if `getSupabase()` returns null, `login(email)` silently mints a local `role: 'owner'` session (`id: 'user-001'`).
- **BYOK proxy SSRF & redirect bypass** (`api/byok/proxy.js:92,169`): validates initial URL with `isAllowedProviderUrl`, then calls bare `fetch(url, ...)` with default `redirect: 'follow'` and no DNS/IP pinning — allowing redirect-based SSRF to private/metadata IPs and leaking provider auth headers across redirects.
- **Weak vault KDF** (`server/byok/vault.js:32-36`): derives AES-256-GCM key via raw single-pass `crypto.createHash('sha256').update(secret).digest()` instead of HKDF/scrypt with salt and key-versioning (`kid`) for rotation.
- **Stripe open redirect & missing role check** (`api/stripe/checkout.ts:69-85,206-207`): verifies team membership (`team_members`) but never checks `member.role` (`owner`/`admin` vs `viewer`/`editor`); passes unvalidated caller-supplied `successUrl` and `cancelUrl` directly to Stripe (`L206-207`). Verify `api/stripe/portal.ts` similarly.
- **Missing CSP & third-party CDN scripts** (`landing.html:46-57`, `embed.html:9-27`, `index.html:9-20`): zero `Content-Security-Policy` headers/meta tags in HTML or `vercel.json`; `embed.html:9-15` executes unpinned `cdn.tailwindcss.com` and legacy `pdf.js/2.16.102` from cdnjs (whereas `package.json:140` bundles `pdfjs-dist ^4.10.38`).

## 9. Correctness bugs & broken paths
- **Credit deduction race condition** (`api/usage/record.js:249-305`): performs non-atomic read (`select('credit_balance_cents')` at `L225-229`) -> compute `nextBalance = current + deltaCents` (`L251`) -> insert `usage_events` (`L280`) -> insert `credit_ledger` (`L288`) -> update `credit_balance_cents` (`L299`). Concurrent requests can double-spend credits or leave ledger/balance diverged if one write fails.
- **Stale server pricing** (`server/byok/pricing.js:29`): duplicates client pricing with hardcoded `Nov 1, 2026` promo comment (`'machgen:MiniMax-H3-Turbo:video': { unitCost: 0.02 }`) and lags behind `src/data/defaultCostRates.ts`.
- **Placeholder Vercel redirects** (`vercel.json:13,24`): host checks target `ai-video-production-editor.example.com` and `www.ai-video-production-editor.example.com`.
- **Importmap React version mismatch** (`index.html:12`, `landing.html:49`, `embed.html:19`): maps `react@^19.2.1` via `aistudiocdn.com` while `package.json:142` ships `react@^18.2.0`.

## 10. Performance, limits & resource management
`api/byok/proxy.js:178` enforces a timeout (`504`), but buffers provider responses/error text in memory without streaming byte caps. `api/usage/record.js` issues 5 sequential Supabase round-trips per billable call. `src/portal/pages/Billing.tsx` (1,121L) concentrates bootstrap, customer profile, BYOK keys, spend limits, and Stripe flows in one component.

## 11. Error handling, retries & observability
Handlers return raw `error.message` / Supabase error strings to clients (`api/byok/proxy.js:102,111`, `api/stripe/checkout.ts:77,188,234`, `api/usage/record.js:211,230`). No structured request IDs, correlation logs, or secret redaction middleware wrap serverless logs.

## 12. Cost, billing & spend-guard implications
The `api/usage/record.js:249-305` race directly enables credit overrun in `hosted_lite`/`hosted_plan` modes. Dual rate tables (`server/byok/pricing.js` vs `src/data/defaultCostRates.ts` + `src/utils/generationPricing.ts`) let client estimates disagree with server charges. `deltaCents = -Math.max(1, Math.ceil(cost * 100))` (`L249`) rounds every micro-call up to at least 1 cent.

## 13. Duplication, overlap & drift
Pricing tables are duplicated between `server/byok/pricing.js` and `src/data/defaultCostRates.ts`. Host allowlists are duplicated between `server/byok/vault.js:6-7` and `electron/secure-network-proxy.js`. HTML entrypoints (`index.html`, `landing.html`, `embed.html`) repeat identical stale `aistudiocdn.com` importmaps.

## 14. Documentation & contract drift
- **Critical contradiction**: `docs/LEGACY_ROOT_FOLDERS.md:11` labels `api/` as `"Old helpers; api/ is the early hosted-API sketch. Not imported by src/."` — FALSE in practice: `src/App.tsx:2904,3202,8773`, `src/portal/pages/Billing.tsx:254-657`, `src/services/byokProxyClient.ts:116`, and `src/services/subscriptionService.ts:42,75,106` actively `fetch('/api/...')`.
- **Version & repo drift**: `landing.html:30` advertises `"softwareVersion": "2.5.0"` vs `package.json:4` `"4.0.18"`. `landing.html:17,32-33` and `src/landing/LandingFooter.tsx:43` still point to `https://github.com/LudwigKienle/ai-video-production-editor` / `LudwigKienle`.

## 15. Test coverage & verification gaps
`src/landing/imprintAddress.test.ts` is the sole test inside `src/landing/`. Neither `api/` nor `server/byok/` runs in `.github/workflows/pr-checks.yml` (zero unit tests for `vault.js`, `proxy.js`, `checkout.ts`, `usage/record.js`, or `pricing.js`).

## 16. CI, build & release coverage
`vercel.json` builds Vite web bundles (`npm run build:web`), which omit server-side TypeScript checks for `api/*.ts` unless covered by `tsconfig.build.json`. `pr-checks.yml` never exercises `api/` or `server/byok/` security or pricing parity.

## 17. Compatibility & migration risks
Removing `api/auth/login.js` and the mock-owner fallback in `src/portal/services/auth.ts` breaks any local demo flows relying on unconfigured Supabase. Switching `server/byok/vault.js` from SHA-256 to HKDF requires versioned ciphertext prefixes (`v2:`) plus lazy re-encryption on read so existing `byok_provider_keys` rows remain decryptable.

## 18. Missing capabilities & industry gaps
Missing atomic Postgres credit-debit RPC, idempotency keys on `api/usage/record.js`, key-rotation (`kid`) for BYOK vault, CSP/HSTS/X-Frame-Options security headers in `vercel.json`, rate limiting on `/api/*`, and server-side RBAC enforcement for billing endpoints.

## 19. Recommended target architecture
Replace `api/usage/record.js` read-modify-write with one transactional Postgres RPC (`debit_team_credits(team_id, delta_cents, idempotency_key, event_json)`). Move shared pricing/host specs into a generated JSON/JS bundle consumed by both `src/` and `server/byok/`. Enforce `redirect: 'manual'` + DNS/IP pinning in `api/byok/proxy.js`. Remove demo stubs from deployable `api/` routes.

## 20. Consolidation & decoupling plan
1. Delete or gate `api/auth/login.js`, `api/projects/index.js`, `api/teams/index.js` stubs; restrict `src/portal/services/auth.ts` mock user to `import.meta.env.DEV` only (or remove).
2. Unify `server/byok/pricing.js` with `src/data/defaultCostRates.ts` via one source JSON.
3. Decompose `src/portal/pages/Billing.tsx` (1,121L) into focused plan, customer, BYOK keys, and limits panels.
4. Update `docs/LEGACY_ROOT_FOLDERS.md:11` immediately to mark `api/` as live hosted code.

## 21. UX / operator / developer experience impact
Users lose silent fake-owner login confusion when Supabase env vars are missing, instead seeing an explicit configuration error. Billing pages gain predictable return URLs and truthful pricing synced with desktop estimates.

## 22. AI & agent integration opportunities
Once BYOK proxy SSRF, atomic credit debit, and idempotency keys are resolved, cloud/team agents can safely call `/api/byok/proxy` with enforceable per-team credit caps instead of desktop-only local keys.

## 23. Concrete acceptance criteria
- `api/auth/login.js` removed from Vercel deployment; `src/portal/services/auth.ts` never mints `role: 'owner'` in production builds.
- `api/byok/proxy.js`: `redirect: 'manual'`, DNS/IP public-address check, auth-header strip on cross-origin redirect, response byte cap.
- `server/byok/vault.js`: HKDF key derivation with salted versioned envelope (`v2:`) and legacy read migration.
- `api/stripe/checkout.ts` & `portal.ts`: allowlisted origin-validated `successUrl`/`cancelUrl`/`returnUrl` + `owner`/`admin` role check.
- `api/usage/record.js`: atomic Postgres RPC preventing negative balance under concurrent requests, idempotency key enforced, synced pricing table.
- `index.html`, `landing.html`, `embed.html`, `vercel.json`: stale React 19 importmaps & CDN Tailwind/pdfjs `2.16.102` removed, CSP headers added, `example.com` redirects updated, version read from `package.json` (`4.0.18`) and canonical repo URL verified.
- `docs/LEGACY_ROOT_FOLDERS.md:11` corrected to reflect live `api/`.

## 24. Verification & proof plan
Add CI tests for: concurrent `usage/record` simulation against mocked/local Postgres RPC, `byok/proxy` redirect-to-`127.0.0.1`/`169.254.169.254` refusal, `vault.js` `v1`->`v2` round-trip, `checkout.ts` open-redirect and `viewer` role `403` rejection, HTML check banning `aistudiocdn.com`/`2.5.0`/`example.com`, and pricing parity test between `server/byok/pricing.js` and `src/data/defaultCostRates.ts`.

## 25. Dependencies, blockers & open owner questions
- Owner must confirm canonical public domain (replacing `example.com` in `vercel.json`), canonical GitHub org/repo URL (replacing `LudwigKienle`), and whether hosted billing (`F-101`) is active production or slated for a separate repo/service.
- Rotation schedule for `BYOK_VAULT_SECRET` and Supabase migration deployment window for atomic credit RPC.

## 26. Implementation priority
**P0 (block production billing/BYOK exposure)** — remove `api/auth/login.js` & mock-owner fallback, fix `api/byok/proxy.js` SSRF/redirects, enforce `api/stripe/checkout.ts` return-URL validation + role check, replace `api/usage/record.js` race with atomic RPC, upgrade `server/byok/vault.js` KDF, and fix `docs/LEGACY_ROOT_FOLDERS.md:11`. HTML CSP/importmap/version/repo cleanup follows as **P1**.
