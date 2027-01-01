# HOSTED — Optional account, usage, billing and provider APIs
<!-- Partially implemented | REFACTOR | P0 | Hosted account boundary | Two concurrent attempts with the same operation ID create one debit and demo records never appear in a live tenant -->

**Partially implemented · REFACTOR · P0** · Hosted account boundary

## Workflow and ownership

src/services/subscriptionService.ts:42, :75 and :106 call bootstrap, checkout and portal endpoints. src/services/byokProxyClient.ts:116 reaches api/byok/proxy.js:87, :137 with team and cap checks. api/usage/record.js:248, :288, :299 separate balance read, ledger insertion and balance update. docs/supabase-billing.sql:57 describes credit rows. Three other handlers in api/auth/login.js:1, api/projects/index.js:1 and api/teams/index.js:1 return fixtures.

## Limits and operational exposure

Concurrent writes or interrupted requests need reconciliation tests. A demo response and a verified membership should never look alike. Server transport and payment provider availability are unverified. Cost labels should distinguish estimates, reservations and settled amounts. Keep expensive retries outside synchronous account reads.

## Design and transition

Isolate demo routes at deployment. Authorize per team and operation and commit usage, ledger and balance in one transaction keyed by operation. Reconcile uncertain provider outcomes before retry. Preserve old ledger rows, dual-read prior formats and provide aggregate variance alerts without storing creative payloads.

## Verification

Use synthetic tenants, fake checkout, duplicate events and injected failures. Exercise the desktop without an account. Compare totals from ledger and balance after reconnect. **Pass when** Two concurrent attempts with the same operation ID create one debit and demo records never appear in a live tenant.
