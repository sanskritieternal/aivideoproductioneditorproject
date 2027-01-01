# SYS_HOSTED

## What it is for

Sign-in and payment for the web version only.

Price catalogue for hosted plans and credit packs, Supabase table types and website texts.

Optional web version: sign-in, team and trial set-up, Stripe payments, hosted credits, stored team API keys with a provider proxy and daily cap, and the public website pages. The desktop app does not use these.

The public website (landing and info pages) and the web portal for sign-in, teams, projects, billing, own-key vault and usage.

Next-step note for the hosted portal (read).

Supabase SQL for the hosted portal: teams, projects, usage, billing and team-supplied provider keys. Lower priority by the severity rules.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_HOSTED-01 | Sign in with email link, Google or Discord | Unable to verify | KEEP | It is shown only in the browser version and needs a server. | src/components/StudioLogin.tsx, src/services/studioAuth.ts, src/App.tsx:8854-8877 |
| FT-SYS_HOSTED-02 | Checkout and billing portal | Unable to verify | KEEP | The code calls the web server; it was not called. | src/services/subscriptionService.ts |
| FT-SYS_HOSTED-03 | Local start screen with a director name | Disconnected | REMOVE | The desktop app signs itself in at once, so this page can show only for a moment or after a sign-out. | src/components/AuthScreen.tsx, src/App.tsx:3234-3243, 8854-8857 |
| FT-SYS_HOSTED-04 | Buy a plan from the web pricing screen | Broken | IMPROVE | The browser build sends placeholder price ids. | src/config/stripe.ts:14-19, vite.config.ts:30, src/components/PricingScreen.tsx:280 |
| FT-SYS_HOSTED-05 | Read the website in English, German or French | Fully implemented | KEEP | One footer link label does not match where the link goes. | src/i18n/en.ts, src/i18n/de.ts, src/i18n/fr.ts, src/landing/LandingFooter.tsx:52 |
| FT-SYS_HOSTED-06 | Create a team and 7-day trial at first web sign-in | Partially implemented | IMPROVE | Works for one call, but parallel calls can duplicate teams and it overwrites saved billing contact data. | api/billing/bootstrap.js:33-121, src/App.tsx:3194 |
| FT-SYS_HOSTED-07 | Read billing status and edit billing customer data | Fully implemented | KEEP | Checks session and membership, editing limited to owner and admin; saved to customer_profiles and Stripe (not run live). | api/billing/status.js, api/billing/customer.js, src/portal/pages/Billing.tsx:288 |
| FT-SYS_HOSTED-08 | Buy a plan, licence or credit pack | Partially implemented | IMPROVE | Checkout starts, but credit packs do not reach the balance, failed events are lost and BYO can be removed. | api/stripe/checkout.ts, api/stripe/webhook.ts:125-197 |
| FT-SYS_HOSTED-09 | Open the Stripe customer portal | Fully implemented | IMPROVE | Works by code reading but any team role can open it. | api/stripe/portal.ts, src/services/subscriptionService.ts:106 |
| FT-SYS_HOSTED-10 | Charge hosted credits for each generation | Broken | REDESIGN | Balance upsert fails on the required mode column and the price list is out of date. | api/usage/record.js:280-305 |
| FT-SYS_HOSTED-11 | Save, list and remove team provider keys (encrypted) | Fully implemented | KEEP | AES-256-GCM, only a mask is returned, writes limited to owner and admin. | api/byok/keys.js, server/byok/vault.js:54-80 |
| FT-SYS_HOSTED-12 | Call providers with the stored team key | Fully implemented | IMPROVE | Host allow-list is in place; cost estimate trusts the client. | api/byok/proxy.js, server/byok/vault.js:82-118 |
| FT-SYS_HOSTED-13 | Set a daily spend cap and see today's use | Partially implemented | IMPROVE | Saved and checked, but advisory only; a cap of 0 or an invalid number means no cap. | api/byok/limits.js, server/byok/limits.js:66 |
| FT-SYS_HOSTED-14 | Automatic credit top-up | UI only | REMOVE | Nothing on the server reads the auto_topup fields, and there is no insert rule so the upsert from the browser is likely refused. | src/portal/pages/Billing.tsx:504-537, docs/supabase-billing.sql |
| FT-SYS_HOSTED-15 | Demo routes for login, projects, teams | Mock implementation | REMOVE | Public routes return invented data and a demo token; no caller found. | api/auth/login.js:6, api/projects/index.js, api/teams/index.js |
| FT-SYS_HOSTED-16 | Health check | Fully implemented | KEEP | Simple status answer. | api/health.js |
| FT-SYS_HOSTED-17 | Shared Supabase session provider | Disconnected | REMOVE | No component uses SupabaseProvider or useSupabase. | src/contexts/SupabaseContext.tsx |
| FT-SYS_HOSTED-18 | Public website: home (with EN, DE, FR), pricing, FAQ, contact, legal pages | Partially implemented | IMPROVE | Pages render from shared parts; platform and version claims are old and legal texts are very short. | index.html, landing.html, landing-en.html, landing-fr.html, src/landing-en.tsx, src/faq.tsx, src/contact.tsx, src/agb.tsx, src/datenschutz.tsx, src/landing.css |
| FT-SYS_HOSTED-19 | Read the landing page in English, German or French and switch language | Fully implemented | KEEP | Single-language pages pass their language and the main page follows the switch. | src/landing/LandingPage.tsx:31, src/landing/usePageTranslation.ts:11 |
| FT-SYS_HOSTED-20 | Download the app or open GitHub from the website | Fully implemented | KEEP | Plain links to the releases page. | src/landing/LandingPage.tsx:40 |
| FT-SYS_HOSTED-21 | Watch the demo video, open FAQ items, use the mobile menu and scroll to top | Fully implemented | KEEP | All are local page behaviour. | src/landing/landingSections.tsx:288, src/landing/LandingNav.tsx:46, src/landing/LandingLayout.tsx:66 |
| FT-SYS_HOSTED-22 | Read the services, software, portfolio, pricing and withdrawal pages | Partially implemented | INVESTIGATE | The pages render, but some describe agency services and the portfolio page shows developer setup text. | src/portfolio.tsx:69, src/services.tsx:22, src/pricing.tsx:30 |
| FT-SYS_HOSTED-23 | Sign in to the portal with Discord and sign out | Unable to verify | KEEP | Needs a configured Supabase project. | src/portal/pages/Login.tsx:14, src/portal/services/auth.ts:131 |
| FT-SYS_HOSTED-24 | See teams, projects and usage tables | Unable to verify | INVESTIGATE | Tables are read directly, but the shipped access rules look recursive. | src/portal/services/dataService.ts:19, docs/supabase-rls.sql:30 |
| FT-SYS_HOSTED-25 | Invite a team member | UI only | REMOVE | The button has no action. | src/portal/pages/TeamDetail.tsx:30 |
| FT-SYS_HOSTED-26 | Open a project's storyboard from the portal | Disconnected | REDESIGN | The embed ignores the team and project ids and saves nothing. | src/portal/pages/ProjectDetail.tsx:22-31 |
| FT-SYS_HOSTED-27 | Buy a plan or credit pack through Stripe Checkout | Partially implemented | IMPROVE | Checkout is wired, but credit packs are not added to the balance with the shipped tables. | src/portal/pages/Billing.tsx:427, api/stripe/checkout.ts:131, api/stripe/webhook.ts:153 |
| FT-SYS_HOSTED-28 | Open the Stripe customer portal and view invoices | Unable to verify | KEEP | Wired to the server; needs real Stripe. | src/portal/pages/Billing.tsx:475, api/stripe/portal.ts:89 |
| FT-SYS_HOSTED-29 | Turn on automatic credit top-up | UI only | REMOVE | No server code reads the setting, and the save is blocked by the database rules. | src/portal/pages/Billing.tsx:508-531 |
| FT-SYS_HOSTED-30 | Save billing customer details | Broken | IMPROVE | The page reloads itself without end and overwrites what is being typed. | src/portal/pages/Billing.tsx:401,425 |
| FT-SYS_HOSTED-31 | Save and remove team provider keys and set a daily spend cap | Partially implemented | IMPROVE | Server storage is encrypted and masked, but the reload loop affects this page. | src/portal/pages/Billing.tsx:575-690, api/byok/keys.js |
| FT-SYS_HOSTED-32 | Portal sign-in, teams and billing next steps | Unable to verify | INVESTIGATE | A planning note; the portal code was not checked. | docs/portal-mvp-next.md:1-22 |
| FT-SYS_HOSTED-33 | Set up teams, projects and usage tables with row rules | Unable to verify | INVESTIGATE | The team_members rules refer to their own table, which Postgres normally rejects; not run against a database. | docs/supabase-schema.sql, docs/supabase-rls.sql:30-58 |
| FT-SYS_HOSTED-34 | Set up billing, credits and team provider key tables | Unable to verify | IMPROVE | The API stores keys encrypted and returns only masks, but the direct row rules are wider than needed. | docs/supabase-billing.sql:159-264, api/byok/keys.js:40-49 |

## How data moves

- The browser session comes from Supabase; plans and credits come from the web server.
- Plan selection to /api/stripe/checkout with the team id and the signed-in token.
- The browser sends the Supabase session token and teamId to the /api routes. The routes use the Supabase service role to read and write teams, team_billing, billing_accounts, billing_events, credit_ledger, usage_events and byok_* tables; Stripe receives customer data and sends webhooks back; the proxy sends requests to AI providers with the decrypted team key and returns the answer.
- The browser signs in with Supabase and reads teams, projects, usage and billing tables directly. Billing actions call /api/billing, /api/stripe and /api/byok with the session token; the server writes to Supabase and Stripe. The portal user is cached in localStorage (bw_portal_user). The website itself saves only the chosen language.
- None; a document that is not shown in the app.
- The API uses the Supabase service role to write; the portal and app read some tables directly with the signed-in user (App.tsx:3187, portal dataService.ts).

## Works well, keep

- The desktop app asks for no account.
- The server rejects plans it cannot resolve.
- Every billing and key route checks the session and team membership
- Provider keys are encrypted at rest and never returned
- The proxy allows only https to listed provider hosts
- Stripe webhook signature is verified on the raw body
- The server functions check the session token and team membership before acting.
- Provider keys are stored encrypted and only a masked form comes back to the browser.
- The landing page is one component for all three languages, and tests hold the offer and the imprint in step.
- Provider keys are encrypted before storage and the API returns only the mask.

## In use

- Portal billing shows status messages for errors; a failed usage record is ignored silently in the studio
- Billing has one status banner for success and errors and shows no per-field validation.
- The portal is dark only and English, apart from a few German words on Billing.

## Overlaps

- **server/byok/pricing.js and src/data/defaultCostRates.ts**: Price table copied a third time in api/usage/record.js Suggestion: Share the server table; delete the copy. (api/usage/record.js:50, server/byok/pricing.js:14)
- **server/byok/common.js**: Token and team membership checks written again in six routes Suggestion: Share one helper. (api/billing/status.js, api/billing/customer.js, api/stripe/checkout.ts, api/stripe/portal.ts, api/usage/record.js)
- **SYS_SETTINGS**: The portal BYOK vault and the desktop app both hold provider keys. Suggestion: Keep apart: web team keys and local desktop keys serve different products. (src/portal/pages/Billing.tsx:129)
- **SYS_COST**: Plans and prices are written in the client catalogue, the portal page text and the SQL seed. Suggestion: Make one list the source and test that the others match. (src/config/stripe.ts, src/portal/pages/Billing.tsx:96, docs/supabase-billing.sql)

## Missing

- Atomic credit and spend accounting
- Any test of the api routes
- Role checks on checkout and the Stripe portal
- Complete privacy, terms and withdrawal information for selling
- Creating a project or team, inviting members and changing roles, which the Overview page promises.
- Error states: team and project detail pages show 'Loading...' for ever when the record is missing.
- Protection so credit and entitlement columns can be changed only by the server.

## Improvements, best first

- Remove the local start screen and its fake waiting time, or use it to ask for the real name
- Send the plan id from the browser and let the server choose the Stripe price.
- Decide whether the web business is really offered; if not, take payment routes and demo routes off the deployment
- If it stays: fix the credit pack plan id, the balance update and the webhook retry first
- Check the error of every Supabase write
- Use server/byok/common.js and pricing.js everywhere (auth helpers are copied in bootstrap, status, customer, checkout, portal and record; some accept VITE_SUPABASE_URL and some do not)
- Remove the unused alias routes create-checkout-session and create-portal-session
- Stop the Billing reload loop by reading the current user once.
- Fix the credit pack plan id and check database errors in the webhook.
- Remove direct browser writes to team_billing and drop its update policy.
- Remove Auto Top-up and Send Invite until they work.
- Do not set byo_entitled for trial teams.
- Use one language on the Billing page (it mixes German into English).
- Use a security definer function for membership checks.
- Remove the client update rule on team_billing.
- Do not let any team member select encrypted_key (byok_provider_keys_select).

## Tests

- One text check on AuthScreen. No tests for sign-in or checkout.
- Dictionary parity and site text tests exist (names only).
- No test covers any api route or server/byok logic. Only src/data/defaultCostRates.test.ts compares app rates with server/byok/pricing.js, not with record.js.
- src/i18n tests cover landing texts, offer, navigation and facts; src/landing/imprintAddress.test.ts covers the address. No test covers src/portal or src/lib/supabase.ts.
- No database rule tests were found.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0651 | P3 | A first sign-in can create two teams, and after that every sign-in creates another | one reader only | api/billing/bootstrap.js:48 |
| F-0652 | P3 | Each sign-in overwrites the billing name and e-mail that the user saved | one reader only | api/billing/bootstrap.js:72 |
| F-0653 | P3 | Trial users cannot buy the 29 euro own-key licence | one reader only | api/billing/bootstrap.js:101 |
| F-0654 | P3 | Hosted plan customers pay credits but still need their own provider keys | one reader only | api/byok/proxy.js:83 |
| F-0655 | P3 | The BYOK daily spend cap can be passed: the client says what the call costs | one reader only | api/byok/proxy.js:115 |
| F-0656 | P3 | Checkout accepts any price id but grants the plan named by planKey | one reader only | api/stripe/checkout.ts:141 |
| F-0657 | P3 | A subscription or credit purchase removes a paid lifetime BYOK licence | one reader only | api/stripe/webhook.ts:61 |
| F-0658 | P3 | A bought credit pack is not added to the balance | one reader only | api/stripe/webhook.ts:153 |
| F-0659 | P3 | A failed Stripe webhook is never retried: the event is marked done before it is handled | one reader only | api/stripe/webhook.ts:276 |
| F-0660 | P3 | Hosted credits have their own old price list, so many new models are charged far too little | one reader only | api/usage/record.js:50 |
| F-0661 | P3 | Hosted usage is probably never taken off the credit balance | one reader only | api/usage/record.js:297 |
| F-0662 | P3 | Billing rules let a team owner or admin change their own credit balance | one reader only | docs/supabase-billing.sql:168 |
| F-0663 | P3 | Shipped team access rules refer to themselves | one reader only | docs/supabase-rls.sql:30 |
| F-0664 | P3 | Public website describes a macOS-only app at version 2.5.0 and sends downloads to another GitHub account | one reader only | landing.html:30 |
| F-0665 | P3 | Web pricing screen sends placeholder Stripe price ids | one reader only | src/config/stripe.ts:14 |
| F-0666 | P3 | Privacy page does not name the services the site uses, and fonts load from Google without consent | one reader only | src/datenschutz.tsx:33 |
| F-0667 | P3 | Small grey text on the public pages is hard to read | one reader only | src/landing.css:32 |
| F-0668 | P3 | Billing page reloads itself without end | one reader only | src/portal/pages/Billing.tsx:401 |
| F-0669 | P3 | Auto top-up does nothing and cannot be saved | one reader only | src/portal/pages/Billing.tsx:516 |
| F-0670 | P3 | Opening a project's storyboard from the portal gives an empty screen and saves nothing | one reader only | src/portal/pages/ProjectDetail.tsx:31 |
| F-0724 | P4 | Website footer link says 'Download newest version' but opens the web studio | one reader only | src/landing/LandingFooter.tsx:16 |
| F-0725 | P4 | Public pages still show a second offer and developer setup text | one reader only | src/portfolio.tsx:69 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
