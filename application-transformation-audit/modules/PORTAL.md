# PORTAL — Account portal and team metrics
<!-- Partially implemented | REDESIGN | P1 | Hosted account boundary | Missing configuration is clearly distinct from empty authorized data and a failed query offers a retry -->

**Partially implemented · REDESIGN · P1** · Hosted account boundary

## Workflow and ownership

Hash routing in src/portal/PortalApp.tsx:15 serves overview, teams, projects, detail screens, billing and admin analytics (:86). src/portal/services/auth.ts:99 resolves a session with a local fallback. src/portal/services/dataService.ts:18, :29 and :40 use Supabase when configured. Absent clients return sample rows, while failed list requests can return empty arrays.

## Limits and operational exposure

This collapses no-data and unavailable-service states. Cached identity and a local role gate cannot establish remote rights. Table-wide reads need pagination and explicit tenant filters as accounts grow. A demo can incorrectly influence production decisions.

## Design and transition

Make demo an explicit data source with a persistent banner. Use tagged results with source, freshness, error and page cursor. Keep hash routes, invalidate cached views on membership change and derive usage summaries only from authorized, reconciled records. Leave editing entirely local if unavailable.

## Verification

Test missing client, expired session, two memberships, viewer access, rejected requests, large result sets and logout. Inspect the displayed source and verify state isolation. **Pass when** Missing configuration is clearly distinct from empty authorized data and a failed query offers a retry.
