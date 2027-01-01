# SDK — Storyboard embed and host bridge
<!-- Partially implemented | IMPROVE | P2 | Embedding protocol | A compatible host completes handshake and restores a project while an unexpected origin or stale session has no effect -->

**Partially implemented · IMPROVE · P2** · Embedding protocol

## Workflow and ownership

The web build includes embed and host demo inputs (vite.config.ts:62). src/sdk/storyProjectEmbedHost.ts:71 builds the URL and :101 creates the client. src/sdk/StoryProjectEmbed.tsx:96 parses allowed origins, :198 establishes session options, :227 posts results and :246 checks the origin. The separate packages/storyboard-embed-sdk/package.json:1 is a distribution boundary.

## Limits and operational exposure

Optional session setup and wildcard modes require an explicit trust decision. A large storyboard can block serialization. A host needs to distinguish receipt, schema compatibility and actual project save. There is no live third-party integration evidence here.

## Design and transition

Publish a shared typed message schema with protocol version, declared features, bounded media references, request IDs, source and origin policy. Preserve existing host names behind negotiation and isolate demo defaults. Offer read-only shot summaries to approved hosts without automatically exporting scripts.

## Verification

Run host and iframe fixtures across two origins with late replies, version skew, empty state, large images and remounts. Compare public package and in-tree event types. **Pass when** A compatible host completes handshake and restores a project while an unexpected origin or stale session has no effect.
