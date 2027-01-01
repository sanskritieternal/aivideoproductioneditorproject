# Ai Assistant

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## C01 · Enforce the declared destination on attachments · P0

**Module gate** — Local-only attachment handling makes zero outbound calls

Resolve modality and final recipient before decoding or fetching remote bytes. Show a blocking local-only outcome when no local vision route exists. Require new consent on route change and redact metadata.

**Risk** — A provider fallback can change recipients. Re-evaluate the resolved route on each attempt.

**Test** — Mock local text, remote vision, disabled networking, revoked permission, stale selection and nested retries. Assert zero remote calls in local-only mode.
