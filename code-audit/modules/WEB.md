# WEB — Public site, help and marketing pages
<!-- Fully implemented | IMPROVE | P2 | Public web surfaces | All page inputs resolve and each showcased workflow states its real availability and prerequisites -->

**Fully implemented · IMPROVE · P2** · Public web surfaces

## Workflow and ownership

vite.config.ts:47 defines multiple HTML inputs for product pages, translations, service information, terms, help, studio and portal. src/landing.tsx:4 mounts the landing component. vercel.json:1 configures the web build and redirects. The classification covers routed static entries, without any claim of deployed service availability.

## Limits and operational exposure

Marketing and embedded editor inputs share a build but have different performance and privacy needs. Manual screenshots and translated claims age independently. Site analytics should have no access to project state. A desktop-only operation can be mistaken for a browser feature.

## Design and transition

Preserve public URLs, locale entry points and legal pages. Generate capability badges from reviewed evidence, separate site bundles from editing imports and mark screenshots with tested versions. Automate broken link and stale claim detection, leaving public copy changes for review.

## Verification

Build web entries in disposable output, inspect asset requests and deep links with networking off, compare localized claims to capability fixtures and verify that no project data is needed. **Pass when** All page inputs resolve and each showcased workflow states its real availability and prerequisites.
